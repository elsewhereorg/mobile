/**
 * Realistic mock DTOs in the exact wire shape of the Django API. Running them
 * through the real adapters means the mock path exercises the same mapping
 * code as production. All people and content here are fictional.
 */
import type {
  BlogArticleDTO,
  DiscussionDTO,
  MomentDTO,
  PostDTO,
  QuestionDTO,
  UserDTO,
} from '../api/dto';

const BASE = Date.parse('2026-12-06T12:00:00Z');
const ago = (minutes: number) => new Date(BASE - minutes * 60_000).toISOString();
const img = (seed: string, w = 1080, h = 1350) => `https://picsum.photos/seed/${seed}/${w}/${h}`;

/** Public test streams: Mux (HLS), Apple (HLS fMP4) and progressive MP4s. */
export const TEST_VIDEOS = {
  hlsMux: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
  hlsApple:
    'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
  // 10 s, 640×360 H.264 clips (the old Google sample bucket now returns 403).
  mp4: 'https://test-videos.co.uk/vids/jellyfish/mp4/h264/360/Jellyfish_360_10s_1MB.mp4',
  mp4Alt: 'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4',
} as const;

const user = (id: number, handle: string, display_name: string, bio = ''): UserDTO => ({
  id,
  handle,
  display_name,
  bio,
  avatar: img(`avatar-${handle}`, 200, 200),
  cover: null,
  website: '',
  created_at: ago(60 * 24 * 300),
});

export const USERS = {
  wren: user(1, 'wren', 'Wren Okafor', 'Field recordist. Writes about sound and small towns.'),
  tomas: user(2, 'tomas', 'Tomás Lindqvist', 'Backend engineer, occasional baker.'),
  amara: user(3, 'amara', 'Amara Celik', 'Illustrator. Ferries, birds, typography.'),
  jun: user(4, 'jun', 'Jun Hayashi', 'Runs the Night Cyclists world.'),
  priya: user(5, 'priya', 'Priya Raman', 'Teaches physics. Answers questions too long.'),
  milo: user(6, 'milo', 'Milo Brandt', 'Self-hosting everything.'),
} as const;

/** The signed-in viewer in mock mode. */
export const VIEWER = USERS.wren;

const post = (p: Partial<PostDTO> & Pick<PostDTO, 'id' | 'author' | 'body'>, minutesAgo: number): PostDTO => ({
  visibility: 'public',
  world: null,
  reply_to: null,
  like_count: 0,
  reply_count: 0,
  liked: false,
  bookmarked: false,
  created_at: ago(minutesAgo),
  updated_at: ago(minutesAgo),
  ...p,
});

export const POSTS: PostDTO[] = [
  post(
    {
      id: 101,
      author: USERS.tomas,
      body: 'Moved our instance from SQLite to Postgres this weekend.\n\nZero downtime, one very nervous hour.',
      like_count: 48,
      reply_count: 6,
      liked: true,
    },
    12,
  ),
  post(
    {
      id: 102,
      author: USERS.amara,
      body: 'Sketchbook from the ferry crossing. Swipe for the gulls.',
      like_count: 212,
      reply_count: 14,
      bookmarked: true,
      media: [
        { type: 'image', url: img('ferry-1'), width: 1080, height: 1350, alt_text: 'Pencil sketch of a ferry deck' },
        { type: 'image', url: img('ferry-2'), width: 1080, height: 1350, alt_text: 'Watercolour gulls over grey water' },
        { type: 'image', url: img('ferry-3'), width: 1080, height: 1350, alt_text: 'Harbour lights at dusk' },
      ],
    },
    34,
  ),
  post(
    {
      id: 103,
      author: USERS.jun,
      body: 'Tonight’s route, 42 km along the river. Join us at 21:00.',
      like_count: 31,
      reply_count: 3,
      media: [
        {
          type: 'video',
          url: TEST_VIDEOS.mp4,
          poster: img('river-ride', 1280, 720),
          width: 640,
          height: 360,
          duration_ms: 10_000,
          alt_text: 'Bike headlight on a river path at night',
        },
      ],
    },
    58,
  ),
  post(
    {
      id: 104,
      author: USERS.milo,
      body: 'Hot take: every self-hosted app should ship a one-command backup script. Ours is `backup.sh` and it has saved me twice.',
      like_count: 97,
      reply_count: 22,
      visibility: 'followers',
    },
    95,
  ),
  post(
    {
      id: 105,
      author: USERS.priya,
      body: 'A student asked why the sky isn’t violet if shorter wavelengths scatter more. Best question of the term.',
      like_count: 340,
      reply_count: 41,
    },
    140,
  ),
  post({ id: 106, author: USERS.wren, body: 'Recorded rain on a tin roof for three hours. No regrets.', like_count: 18 }, 300),
];

/** Replies to post 101, exercising parentId/depth on posts. */
export const POST_REPLIES: PostDTO[] = [
  post({ id: 151, author: USERS.milo, body: 'pg_dump | pg_restore, or something fancier?', reply_to: 101, like_count: 4 }, 10),
  post({ id: 152, author: USERS.tomas, body: 'pgloader. It handled the type mapping.', reply_to: 101, like_count: 7 }, 8),
];

const moment = (
  m: Partial<MomentDTO> & Pick<MomentDTO, 'id' | 'author' | 'media' | 'media_type'>,
  minutesAgo: number,
): MomentDTO => ({
  kind: 'post',
  story: {},
  caption: '',
  alt_text: '',
  visibility: 'public',
  like_count: 0,
  comment_count: 0,
  view_count: 0,
  liked: false,
  viewed: false,
  created_at: ago(minutesAgo),
  expires_at: null,
  ...m,
});

export const MOMENTS: MomentDTO[] = [
  moment(
    {
      id: 201,
      author: USERS.jun,
      media: TEST_VIDEOS.hlsMux,
      media_type: 'video',
      caption: 'Night ride, timelapse 🌙',
      like_count: 1204,
      comment_count: 88,
      view_count: 18_400,
    },
    20,
  ),
  moment(
    {
      id: 202,
      author: USERS.amara,
      media: TEST_VIDEOS.mp4Alt,
      media_type: 'video',
      caption: 'Inking the harbour, sped up.',
      like_count: 860,
      comment_count: 31,
      view_count: 9_120,
      liked: true,
    },
    75,
  ),
  moment(
    {
      id: 203,
      author: USERS.tomas,
      media: TEST_VIDEOS.hlsApple,
      media_type: 'video',
      caption: 'Sourdough, 36-hour ferment, in 30 seconds.',
      like_count: 432,
      comment_count: 19,
      view_count: 5_300,
      viewed: true,
    },
    180,
  ),
  moment(
    {
      id: 204,
      author: USERS.wren,
      media: img('rooftop-rain', 1080, 1920),
      media_type: 'image',
      caption: 'Where the rain recording happened.',
      alt_text: 'Wet tin roof under a grey sky',
      like_count: 77,
      comment_count: 5,
      view_count: 1_020,
    },
    320,
  ),
];

export const ARTICLES: BlogArticleDTO[] = [
  {
    id: 301,
    author: USERS.wren,
    blog: 1,
    title: 'The Quiet Map: Recording a Town by Its Sounds',
    slug: 'the-quiet-map',
    excerpt: 'Six months, one microphone and a town that sounds different every hour.',
    body: [
      '# The Quiet Map',
      '',
      'Every town has a **sound signature**. Ours is gulls, a church bell that runs *four minutes late*, and the ferry horn.',
      '',
      '## Method',
      '',
      '1. Pick one corner.',
      '2. Record ten minutes every hour for a day.',
      '3. Repeat each season.',
      '',
      '> The point is not to capture silence. It is to notice what fills it.',
      '',
      '![The harbour corner at dawn](https://picsum.photos/seed/quiet-map/1600/900 "Corner four, 05:40")',
      '',
      '## What I learned',
      '',
      'The loudest hour was not rush hour. It was `06:10`, when the bakery fans and the first ferry overlap. More notes on [my blog](https://example.org/quiet-map).',
      '',
      '---',
      '',
      'Next: mapping the same corner at night.',
    ].join('\n'),
    cover: img('quiet-map', 1600, 900),
    tags: ['sound', 'field-recording', 'towns'],
    status: 'published',
    scheduled_at: null,
    published_at: ago(60 * 26),
    created_at: ago(60 * 30),
    updated_at: ago(60 * 26),
  },
  {
    id: 302,
    author: USERS.milo,
    blog: 2,
    title: 'Self-Hosting a Social Platform for 40 People',
    slug: 'self-hosting-for-40',
    excerpt: 'What it actually costs, what broke, and why backups are the whole job.',
    body: [
      '## Hardware',
      '',
      'A small VPS: 2 vCPU, 4 GB RAM. Postgres, Redis and the app all fit.',
      '',
      '## What broke',
      '',
      '- Email delivery, twice.',
      '- A ~~migration~~ disk that filled with uploaded videos.',
      '',
      '```sh',
      'docker compose exec backend python manage.py migrate',
      './backend/scripts/backup.sh',
      '```',
      '',
      'Monthly cost so far: about the price of two coffees.',
    ].join('\n'),
    cover: img('self-host', 1600, 900),
    tags: ['self-hosting', 'ops'],
    status: 'published',
    scheduled_at: null,
    published_at: ago(60 * 50),
    created_at: ago(60 * 52),
    updated_at: ago(60 * 50),
  },
];

export const QUESTIONS: QuestionDTO[] = [
  {
    id: 401,
    author: USERS.amara,
    world: null,
    title: 'Why isn’t the sky violet if shorter wavelengths scatter more?',
    body: 'Rayleigh scattering goes as 1/λ⁴, so violet should win. What am I missing?',
    topics: ['physics', 'optics'],
    created_at: ago(200),
    answers: [
      {
        id: 451,
        question: 401,
        question_title: 'Why isn’t the sky violet if shorter wavelengths scatter more?',
        author: USERS.priya,
        body: 'Three things: sunlight has less violet than blue to start with, the upper atmosphere absorbs some violet, and our eyes are much less sensitive to violet. The mix of scattered light, as our cones read it, looks sky blue.',
        is_accepted: true,
        vote_score: 128,
        viewer_vote: 1,
        created_at: ago(170),
      },
      {
        id: 452,
        question: 401,
        question_title: 'Why isn’t the sky violet if shorter wavelengths scatter more?',
        author: USERS.tomas,
        body: 'Also worth looking up the sky at high altitude: it gets noticeably deeper, which hints at how much the spectrum and the observer matter.',
        is_accepted: false,
        vote_score: 12,
        viewer_vote: 0,
        created_at: ago(150),
      },
    ],
  },
  {
    id: 402,
    author: USERS.milo,
    world: 2,
    title: 'Best way to back up uploaded media on a single VPS?',
    body: 'Postgres dumps are easy. What do you do for a growing media folder?',
    topics: ['self-hosting', 'backups'],
    created_at: ago(400),
    answers: [],
  },
];

export const DISCUSSIONS: DiscussionDTO[] = [
  {
    id: 501,
    world: 1,
    channel: null,
    author: USERS.jun,
    title: 'Route ideas for the winter solstice ride',
    body: 'Longest night of the year. Looking for a loop of 60–80 km with a hot-drink stop around the halfway point.',
    is_pinned: true,
    vote_score: 64,
    viewer_vote: 0,
    reply_count: 7,
    created_at: ago(600),
    updated_at: ago(90),
    replies: [
      {
        id: 551,
        discussion: 501,
        author: USERS.tomas,
        parent: null,
        body: 'The coastal road to the lighthouse and back is about 70 km. The café at the lighthouse stays open late in December.',
        created_at: ago(560),
        children: [
          {
            id: 552,
            discussion: 501,
            author: USERS.jun,
            parent: 551,
            body: 'Is the lighthouse road lit? Some of us have weak lights.',
            created_at: ago(540),
            children: [
              {
                id: 553,
                discussion: 501,
                author: USERS.tomas,
                parent: 552,
                body: 'Lit for the first 20 km, then dark. Bring a spare.',
                created_at: ago(520),
                children: [
                  {
                    id: 554,
                    discussion: 501,
                    author: USERS.milo,
                    parent: 553,
                    body: 'I can bring two spare lights for anyone who needs one.',
                    created_at: ago(500),
                    children: [],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        id: 555,
        discussion: 501,
        author: USERS.amara,
        parent: null,
        body: 'Could we do a shorter option for people who want to turn back at the café?',
        created_at: ago(300),
        children: [
          {
            id: 556,
            discussion: 501,
            author: USERS.jun,
            parent: 555,
            body: 'Yes — 35 km out-and-back from the café. I’ll post both routes.',
            created_at: ago(280),
            children: [],
          },
        ],
      },
      {
        id: 557,
        discussion: 501,
        author: USERS.priya,
        parent: null,
        body: 'Solstice sunset here is 15:52, so we’d be riding in full dark from the start.',
        created_at: ago(90),
        children: [],
      },
    ],
  },
];
