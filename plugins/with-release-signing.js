// Signs local release builds with the private key in ~/abhyas-keys (never in the repo). Without that
// folder (another machine, EAS) nothing changes: the template's public debug key, or EAS's own.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// with-release-signing';
const CONFIG = `signingConfigs {
        ${MARK}
        release {
            def props = new File(System.getProperty('user.home'), 'abhyas-keys/key.properties')
            if (props.exists()) {
                def key = new Properties()
                props.withInputStream { key.load(it) }
                storeFile new File(props.parentFile, key.getProperty('storeFile'))
                storePassword key.getProperty('storePassword')
                keyAlias key.getProperty('keyAlias')
                keyPassword key.getProperty('storePassword')
            }
        }
`;
const RELEASE = /(\n {8}release \{(?:\n\s*\/\/[^\n]*)*\n\s*signingConfig )signingConfigs\.debug\n/;

module.exports = (config) =>
  withAppBuildGradle(config, (cfg) => {
    const { contents } = cfg.modResults;
    if (contents.includes(MARK)) return cfg;
    // a template that changed must stop the build, not quietly fall back to the public key
    if (!contents.includes('signingConfigs {\n') || !RELEASE.test(contents))
      throw new Error('with-release-signing: build.gradle has changed');
    cfg.modResults.contents = contents
      .replace(
        RELEASE,
        '$1signingConfigs.release.storeFile ? signingConfigs.release : signingConfigs.debug\n',
      )
      .replace('signingConfigs {\n', CONFIG);
    return cfg;
  });
