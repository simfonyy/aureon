export function releaseBases(releases, version) {
  const versions = new Set();
  const published = releases
    .filter(r => !r.draft && !r.prerelease && Number.isFinite(Date.parse(r.published_at)) && /^v?\d+\.\d+\.\d+$/.test(r.tag_name))
    .sort((a, b) => Date.parse(a.published_at) - Date.parse(b.published_at));
  for (const release of published) versions.add(release.tag_name.replace(/^v/, ''));
  const order = [...versions].reverse();
  const end = order.indexOf(version) + 1;
  return order.slice(end, end + 2);
}

export function releaseBadgePlugin(version) {
  return {
    name: 'aureon-public-release-bases',
    apply: 'build',
    async config() {
      if (process.env.GITHUB_ACTIONS !== 'true' || process.env.GITHUB_REPOSITORY !== 'simfonyy/aureon') return;
      try {
        const result = await fetch('https://api.github.com/repos/simfonyy/aureon/releases?per_page=100', {
          headers: { Accept: 'application/vnd.github+json' },
          signal: AbortSignal.timeout(6000),
        });
        if (!result.ok) throw new Error('HTTP ' + result.status);
        const bases = releaseBases(await result.json(), version);
        if (bases.length === 2) return { define: { __AUREON_RELEASE_BASES__: JSON.stringify(bases) } };
      } catch (error) {
        console.warn('Using the offline release history for feature labels.', error.message);
      }
      return { define: { __AUREON_RELEASE_BASES__: JSON.stringify(version) } };
    },
  };
}
