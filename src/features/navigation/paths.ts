import type { Href } from 'expo-router';

/**
 * Path builders with no runtime dependency on expo-router, so pure modules (and their tests) can use them.
 * Paths are built at runtime from ids, so they are cast once here rather than at every call site.
 */
export const to = (path: string): Href => path as Href;

export const profileHref = (handle: string) => to(`/profile/${encodeURIComponent(handle)}`);
export const worldHref = (slug: string) => to(`/world/${encodeURIComponent(slug)}`);
export const chatHref = (id: string) => to(`/chat/${encodeURIComponent(id)}`);
