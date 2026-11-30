import { mapGithubProfile, mapGoogleProfile } from './profile-mappers';

describe('mapGoogleProfile', () => {
  it('maps a verified Google profile', () => {
    expect(
      mapGoogleProfile({
        id: '1234',
        displayName: ' Ada Lovelace ',
        emails: [{ value: 'ada@example.com', verified: true }],
        photos: [{ value: 'https://img.example/ada.png' }],
      }),
    ).toEqual({
      provider: 'google',
      providerUserId: '1234',
      email: 'ada@example.com',
      emailVerified: true,
      name: 'Ada Lovelace',
      avatarUrl: 'https://img.example/ada.png',
    });
  });

  it('treats a missing verified flag as unverified', () => {
    const profile = mapGoogleProfile({
      id: '1',
      emails: [{ value: 'ada@example.com' }],
    });
    expect(profile.emailVerified).toBe(false);
  });

  it('handles a profile without email, name or photo', () => {
    expect(mapGoogleProfile({ id: '9' })).toEqual({
      provider: 'google',
      providerUserId: '9',
      email: null,
      emailVerified: false,
      name: null,
      avatarUrl: null,
    });
  });
});

describe('mapGithubProfile', () => {
  it('uses the primary address and its verification status', () => {
    const profile = mapGithubProfile({
      id: '77',
      username: 'octo',
      displayName: null,
      emails: [
        { value: 'old@example.com', verified: true, primary: false },
        { value: 'octo@example.com', verified: true, primary: true },
      ],
      photos: [{ value: 'https://avatars.example/77' }],
    });
    expect(profile).toEqual({
      provider: 'github',
      providerUserId: '77',
      email: 'octo@example.com',
      emailVerified: true,
      name: 'octo',
      avatarUrl: 'https://avatars.example/77',
    });
  });

  it('does not borrow verification from a secondary address', () => {
    const profile = mapGithubProfile({
      id: '77',
      emails: [
        { value: 'victim@example.com', verified: false, primary: true },
        { value: 'other@example.com', verified: true, primary: false },
      ],
    });
    expect(profile.email).toBe('victim@example.com');
    expect(profile.emailVerified).toBe(false);
  });

  it('prefers the display name over the login', () => {
    const profile = mapGithubProfile({
      id: '1',
      username: 'octo',
      displayName: 'Octo Cat',
    });
    expect(profile.name).toBe('Octo Cat');
  });
});
