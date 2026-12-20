import { describe, expect, it } from 'vitest';
import { inviteLink, parseJoinInput } from './shareLinks';

const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';

describe('share links', () => {
  it('builds invite links on the web app', () => {
    expect(inviteLink(ID)).toBe(`https://maierhjakob.github.io/my-organizer/?join=${ID}`);
    expect(inviteLink(ID, 'http://localhost:5173/')).toBe(`http://localhost:5173/?join=${ID}`);
  });

  it('reads the folder id from invite links, Drive links and bare ids', () => {
    expect(parseJoinInput(inviteLink(ID))).toBe(ID);
    expect(parseJoinInput(`https://drive.google.com/drive/folders/${ID}?usp=sharing`)).toBe(ID);
    expect(parseJoinInput(`https://drive.google.com/open?id=${ID}`)).toBe(ID);
    expect(parseJoinInput(`  ${ID} `)).toBe(ID);
  });

  it('rejects anything else', () => {
    expect(parseJoinInput('')).toBeNull();
    expect(parseJoinInput('hello world')).toBeNull();
    expect(parseJoinInput('https://example.com/page')).toBeNull();
  });
});
