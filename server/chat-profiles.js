import { platforms, validUsername } from '../src/coding-data.js';

async function readPublic(url, signal) {
  const response = await fetch(url, { signal, redirect: 'error' });
  if (!response.ok) throw new Error('Profile unavailable');
  return response;
}

async function github(signal) {
  const url = 'https://api.github.com/users/Akhilyalamanchili';
  const [user, repos] = await Promise.allSettled([
    readPublic(url, signal).then(r => r.json()),
    readPublic(url + '/repos?sort=updated&per_page=100', signal).then(r => r.json()),
  ]);
  const { bio, company, location, public_repos, followers, following, created_at } = user.value || {};
  const repositories = repos.value?.map(({ name, description, language, html_url, stargazers_count, updated_at }) =>
    ({ name, description, language, html_url, stargazers_count, updated_at }));
  if (!user.value && !repositories) return;
  return { source: 'GitHub', content: { bio, company, location, public_repos, followers, following, created_at, repositories } };
}

async function linkedin(signal) {
  const url = 'https://www.linkedin.com/in/yalamanchili-akhil-562ba42a9/';
  const html = await (await readPublic(url, signal)).text();
  const text = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!/akhil/i.test(text) || !/yalamanchili/i.test(text)) return;
  return { source: 'LinkedIn', content: text.slice(0, 12000) };
}

export async function lookupProfiles(books, mineProfile, targets, signal, skipLeetCode) {
  const wanted = id => targets.includes('all') || targets.includes(id);
  const jobs = [];
  if (wanted('github')) jobs.push(github(signal));
  if (wanted('linkedin')) jobs.push(linkedin(signal));
  for (const profile of books.flatMap(book => book.coding?.profiles || [])) {
    const { platform, username } = profile;
    const site = platforms.find(p => p.id === platform);
    if (!site || !validUsername(username) || !wanted(platform) || (skipLeetCode && platform === 'leetcode')) continue;
    jobs.push(mineProfile(platform, username).then(result => {
      if (result?.status === 'ok') return { source: 'Live ' + site.name + ' profile', content: result };
    }));
  }
  const results = [];
  await Promise.race([
    Promise.allSettled(jobs.map(async job => {
      const result = await job;
      if (result) results.push(result);
    })),
    new Promise(resolve => signal.addEventListener('abort', resolve, { once: true })),
  ]);
  return results.slice();
}
