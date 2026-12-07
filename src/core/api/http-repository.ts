import { parseNodeId } from '../content/ids';
import { supports, type Interaction, type InteractionPatch } from '../content/interactions';
import type { ContentNode, NodeId, NodePage, Vote } from '../content/types';
import {
  answerToNode,
  articleToNode,
  discussionToNodes,
  makeUrlResolver,
  momentToNode,
  postToNode,
  questionToNodes,
  type UrlResolver,
} from './adapters';
import { pathId, type ApiClient } from './client';
import type {
  AnswerDTO,
  BlogArticleDTO,
  DiscussionDTO,
  MomentDTO,
  PaginatedDTO,
  PostDTO,
  PostLikeResponseDTO,
  RepostResponseDTO,
  QuestionDTO,
  VoteResponseDTO,
} from './dto';
import { mergeFeedPage, type FeedSource } from './feed-merge';
import {
  UnsupportedInteractionError,
  type ContentRepository,
  type HomeFeedParams,
  type NodeThread,
} from './repository';

const HOME_PAGE_SIZE = 20;

/**
 * ContentRepository backed by the Django REST API. This is where the per-kind
 * endpoint differences live, so callers see one uniform interaction model:
 *   - post like:      POST posts/:id/like/            (toggle)
 *   - post bookmark:  POST posts/:id/bookmark/ | DELETE posts/:id/unbookmark/
 *   - moment like:    POST | DELETE moments/:id/like/ (idempotent)
 *   - discussion vote POST discussions/:id/vote/ {value} (same value clears)
 *   - answer vote:    POST questions/:qid/vote-answer/ {answer, value}
 */
export class HttpContentRepository implements ContentRepository {
  protected readonly resolve: UrlResolver;

  constructor(protected readonly api: ApiClient) {
    this.resolve = makeUrlResolver(api.baseUrl);
  }

  async getHomeFeed({ timeline, cursor }: HomeFeedParams, signal?: AbortSignal): Promise<NodePage> {
    const r = this.resolve;
    const posts = this.drfSource<PostDTO>('posts/feed/', { timeline }, (d) => postToNode(d, r));
    // Only posts can be filtered to followed accounts server-side, so Following is posts-only.
    const sources: Record<string, FeedSource> =
      timeline === 'following'
        ? { posts }
        : {
            posts,
            moments: this.drfSource<MomentDTO>('moments/', { kind: 'post' }, (d) => momentToNode(d, r)),
            articles: this.drfSource<BlogArticleDTO>('blogs/', { status: 'published' }, (d) => articleToNode(d, r)),
            questions: this.drfSource<QuestionDTO>('questions/', {}, (d) => questionToNodes(d, r).question),
          };
    return mergeFeedPage(sources, cursor, HOME_PAGE_SIZE, signal);
  }

  /** A DRF PageNumberPagination list as a feed source; the cursor is DRF's absolute `next` URL. */
  private drfSource<T>(
    path: string,
    query: Record<string, string>,
    map: (dto: T) => ContentNode,
  ): FeedSource {
    return async (cursor, signal) => {
      const page = cursor
        ? await this.api.get<PaginatedDTO<T>>(cursor, undefined, signal)
        : await this.api.get<PaginatedDTO<T>>(path, query, signal);
      return { nodes: page.results.map(map), next: page.next };
    };
  }

  async getNode(id: NodeId, signal?: AbortSignal): Promise<ContentNode> {
    const { kind, remoteId } = parseNodeId(id);
    switch (kind) {
      case 'post':
        return postToNode(await this.api.get<PostDTO>(`posts/${pathId(remoteId)}/`, undefined, signal), this.resolve);
      case 'reel':
        return momentToNode(await this.api.get<MomentDTO>(`moments/${pathId(remoteId)}/`, undefined, signal), this.resolve);
      case 'article':
        return articleToNode(await this.api.get<BlogArticleDTO>(`blogs/${pathId(remoteId)}/`, undefined, signal), this.resolve);
      case 'answer':
        return answerToNode(await this.api.get<AnswerDTO>(`answers/${pathId(remoteId)}/`, undefined, signal), this.resolve);
      case 'question':
      case 'discussion':
        return (await this.getThread(id, signal)).root;
      case 'reply':
        // Discussion replies have no standalone endpoint; load them via their thread.
        throw new Error(`Replies are loaded through their thread, not by id (${id})`);
    }
  }

  async getThread(rootId: NodeId, signal?: AbortSignal): Promise<NodeThread> {
    const { kind, remoteId } = parseNodeId(rootId);
    if (kind === 'question') {
      const dto = await this.api.get<QuestionDTO>(`questions/${pathId(remoteId)}/`, undefined, signal);
      const { question, answers } = questionToNodes(dto, this.resolve);
      return { root: question, children: answers };
    }
    if (kind === 'discussion') {
      const dto = await this.api.get<DiscussionDTO>(`discussions/${pathId(remoteId)}/`, undefined, signal);
      const { discussion, replies } = discussionToNodes(dto, this.resolve);
      return { root: discussion, children: replies };
    }
    throw new Error(`Threads are only available for questions and discussions (${rootId})`);
  }

  async interact(before: ContentNode, action: Interaction): Promise<InteractionPatch> {
    if (!supports(before, action.type)) throw new UnsupportedInteractionError(before, action);
    const id = before.remoteId;

    switch (action.type) {
      case 'like': {
        if (before.kind === 'reel') {
          const res = action.value
            ? await this.api.post<PostLikeResponseDTO>(`moments/${pathId(id)}/like/`)
            : await this.api.delete<PostLikeResponseDTO>(`moments/${pathId(id)}/like/`);
          return likePatch(res);
        }
        // Posts: the endpoint toggles. If our view of `liked` was stale, the
        // first toggle lands on the wrong side — toggle once more to converge.
        if (before.viewerState.liked === action.value) return {};
        let res = await this.api.post<PostLikeResponseDTO>(`posts/${pathId(id)}/like/`);
        if (res.liked !== action.value) res = await this.api.post<PostLikeResponseDTO>(`posts/${pathId(id)}/like/`);
        return likePatch(res);
      }
      case 'bookmark': {
        if (action.value) await this.api.post(`posts/${pathId(id)}/bookmark/`);
        else await this.api.delete(`posts/${pathId(id)}/unbookmark/`);
        // The API returns no bookmark count; keep the optimistic metrics.
        return { viewerState: { bookmarked: action.value } };
      }
      case 'repost': {
        // The endpoint toggles; converge like the post like toggle does.
        if (before.viewerState.reposted === action.value) return {};
        let res = await this.api.post<RepostResponseDTO>(`posts/${pathId(id)}/repost/`);
        if (res.reposted !== action.value) res = await this.api.post<RepostResponseDTO>(`posts/${pathId(id)}/repost/`);
        return { viewerState: { reposted: res.reposted }, metrics: { reposts: res.repost_count } };
      }
      case 'vote':
        return this.vote(before, action.value);
    }
  }

  /** Vote endpoints take ±1 and clear when the same value is sent again. */
  private async vote(before: ContentNode, target: Vote): Promise<InteractionPatch> {
    const current = before.viewerState.vote;
    if (current === target) return {};
    const send = (value: -1 | 1) => {
      if (before.kind === 'discussion') {
        return this.api.post<VoteResponseDTO>(`discussions/${pathId(before.remoteId)}/vote/`, { value });
      }
      if (!before.parentId) throw new Error(`Answer ${before.id} has no parent question`);
      const questionId = parseNodeId(before.parentId).remoteId;
      return this.api.post<VoteResponseDTO>(`questions/${pathId(questionId)}/vote-answer/`, {
        answer: Number(before.remoteId),
        value,
      });
    };
    // To clear (target 0) resend the current value; otherwise send the target,
    // which also switches an opposite vote. If our view of the server was stale
    // the result differs from the target; one more send always converges:
    // a cleared target is re-sent, an unwanted vote is sent again to clear it.
    let res = await send(target === 0 ? (current as -1 | 1) : target);
    if (res.viewer_vote !== target) {
      res = await send(target === 0 ? (res.viewer_vote as -1 | 1) : target);
    }
    return { viewerState: { vote: res.viewer_vote }, metrics: { score: res.vote_score } };
  }
}

function likePatch(res: PostLikeResponseDTO): InteractionPatch {
  return { viewerState: { liked: res.liked }, metrics: { likes: res.like_count } };
}
