// Translation checks exercise explicit defaults as well as their base names.
export function profileIds(listing) {
  return listing.flatMap(({ id, versions = [] }) => [
    id,
    ...versions.map(({ version }) => `${id}@${version}`),
  ]);
}

export function translationProfiles(translator) {
  return profileIds([
    ...translator.languages(),
    ...translator.naturalLanguages(),
  ]);
}

// The base fixture already represents the default edition. Keep the original
// order of the base languages followed by independent edition fixtures.
export function fixtureProfiles(listing) {
  return [
    ...listing.map(({ id }) => id),
    ...listing.flatMap(({ id, versions = [] }) =>
      versions
        .filter(({ default: isDefault }) => !isDefault)
        .map(({ version }) => `${id}@${version}`)
    ),
  ];
}
