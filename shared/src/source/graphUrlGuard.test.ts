import { describe, expect, it } from 'vitest';
import { assertDownloadUrl, assertSharePointLink, encodeSharingUrl, GRAPH_ID_PATTERN } from './graphUrlGuard.js';

describe('SharePoint and Graph address checks (DEC-097)', () => {
  it('accepts SharePoint Online and OneDrive links', () => {
    for (const u of ['https://contoso.sharepoint.com/:x:/s/Programs/EaFalconRevC?e=x1', 'https://contoso-my.sharepoint.com/personal/dana/Documents/f.xlsx', 'https://onedrive.live.com/redir?resid=1']) expect(() => assertSharePointLink(u)).not.toThrow();
  });
  it('refuses http, other hosts, look-alikes, userinfo tricks and private addresses', () => {
    for (const u of ['http://contoso.sharepoint.com/f.xlsx', 'https://evil.example/f.xlsx', 'https://sharepoint.com.evil.example/f', 'https://sharepoint.com@evil.example/f', 'https://notsharepoint.com/f', 'https://127.0.0.1/f', 'not a url']) expect(() => assertSharePointLink(u), u).toThrow();
  });
  it('checks download addresses the same way', () => {
    expect(() => assertDownloadUrl('https://contoso.sharepoint.com/_layouts/15/download.aspx?UniqueId=1&tempauth=x')).not.toThrow();
    expect(() => assertDownloadUrl('https://graph.microsoft.com.evil.example/x')).toThrow();
    expect(() => assertDownloadUrl('http://contoso.sharepoint.com/x')).toThrow();
  });
  it('encodes a sharing link as Graph expects ("u!" + unpadded base64url), as the relay does', () => {
    const link = 'https://contoso.sharepoint.com/:x:/s/Programs/EaFalconRevC?e=x1';
    expect(encodeSharingUrl(link)).toBe(`u!${Buffer.from(link, 'utf8').toString('base64url')}`);
    const hebrew = 'https://contoso.sharepoint.com/:x:/s/תוכניות/קובץ?e=1';
    expect(encodeSharingUrl(hebrew)).toBe(`u!${Buffer.from(hebrew, 'utf8').toString('base64url')}`);
  });
  it('accepts Graph ids only in their own alphabet', () => {
    expect(GRAPH_ID_PATTERN.test('b!AbC-12_x.y')).toBe(true);
    expect(GRAPH_ID_PATTERN.test('../me')).toBe(false);
  });
});
