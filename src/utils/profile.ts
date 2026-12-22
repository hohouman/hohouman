export interface ProfileActionLink {
  href: string;
  label: string;
  target?: '_blank' | '_self' | '_parent' | '_top';
  rel?: string;
}

export type SocialLinks = Record<string, string>;

/** 归一化“其他链接”配置：过滤无效项、补全 target / rel */
export function normalizeProfileLinks(links: unknown): ProfileActionLink[] {
  const list = (links as Partial<ProfileActionLink>[] | undefined) ?? [];
  return list
    .filter((link): link is ProfileActionLink => Boolean(link?.href?.trim() && link?.label?.trim()))
    .map((link) => {
      const href = link.href.trim();
      const target = link.target ?? (/^https?:\/\//i.test(href) ? '_blank' : undefined);
      return {
        ...link,
        href,
        label: link.label.trim(),
        target,
        rel: link.rel ?? (target === '_blank' ? 'noreferrer' : undefined),
      };
    });
}

/** 把社交账号配置转为可用的链接列表（邮箱自动补 mailto:） */
export function getSocialLinks(social: unknown): { platform: string; url: string }[] {
  const entries = Object.entries((social as Record<string, string>) ?? {});
  return entries
    .filter(([, url]) => Boolean(url))
    .map(([platform, url]) => ({
      platform,
      url: platform === 'email' && !url.startsWith('mailto:') ? `mailto:${url}` : url,
    }));
}

const ICON_PATHS: Record<string, string> = {
  github: 'M12 2C6.5 2 2 6.5 2 12.2c0 4.6 3 8.4 7.1 9.8.5.1.7-.2.7-.5v-1.8c-2.9.6-3.5-1.2-3.5-1.2-.5-1.2-1.1-1.6-1.1-1.6-.9-.7.1-.7.1-.7 1 .1 1.6 1.1 1.6 1.1.9 1.5 2.4 1.1 3 .9.1-.7.4-1.1.7-1.4-2.3-.3-4.7-1.2-4.7-5.5 0-1.2.4-2.1 1.1-2.9-.1-.3-.5-1.4.1-2.8 0 0 .9-.3 2.9 1.1.8-.2 1.7-.4 2.6-.4s1.8.1 2.6.4c2-1.4 2.9-1.1 2.9-1.1.6 1.4.2 2.5.1 2.8.7.8 1.1 1.7 1.1 2.9 0 4.3-2.4 5.2-4.7 5.5.4.4.8 1 .8 2v2.9c0 .3.2.6.7.5 4.1-1.4 7.1-5.2 7.1-9.8C22 6.5 17.5 2 12 2Z',
  email: 'M4 6.5h16c.8 0 1.5.7 1.5 1.5v8c0 .8-.7 1.5-1.5 1.5H4c-.8 0-1.5-.7-1.5-1.5V8c0-.8.7-1.5 1.5-1.5Zm0 1.6v.2l8 5.1 8-5.1v-.2H4Zm16 8.8V10l-7.6 4.8c-.2.1-.5.1-.8 0L4 10v6.9h16Z',
  default: 'M5 12h14M12 5l7 7-7 7',
};

/** 取社交平台对应的 SVG path（未配置则回退通用箭头） */
export function getSocialIcon(platform: string): string {
  return ICON_PATHS[platform.toLowerCase()] || ICON_PATHS.default;
}
