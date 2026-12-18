// Extends app.json. The Firebase file for Android push notifications is not in
// the repository (it is public): EAS builds receive it as the file environment
// variable GOOGLE_SERVICES_JSON; locally, put google-services.json at the root.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
});
