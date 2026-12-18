// Extends app.json. The Firebase file for Android push notifications is not in
// the repository (it is public): EAS builds receive it as the file environment
// variable GOOGLE_SERVICES_JSON; locally, put google-services.json at the root.
// Without either, the key is left out so `expo start` does not warn about a
// missing file (the dev server does not need it; only native builds do).
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  const local = path.join(__dirname, 'google-services.json');
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? (fs.existsSync(local) ? './google-services.json' : undefined);
  return {
    ...config,
    android: {
      ...config.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
  };
};
