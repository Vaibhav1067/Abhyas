// Windows MAX_PATH: ninja cannot mkdir RNGH's codegen object dir under android/app/.cxx (~266 chars).
// Stage the app's CMake build in a short folder on Windows only; other platforms are untouched.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// with-short-cxx-path';
const BLOCK = `
    ${MARK}
    if (System.getProperty('os.name').toLowerCase().contains('windows')) {
        externalNativeBuild { cmake { buildStagingDirectory = file('C:/cx') } }
    }
`;

module.exports = (config) =>
  withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARK)) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /^android \{\n/m,
        `android {${BLOCK}`,
      );
    }
    return cfg;
  });
