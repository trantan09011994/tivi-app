// Bộ phát phim AetherEngine cần iOS 17.4 trở lên (15 Pro Max đang ở 17.7). Nâng mức tối thiểu của app chính và các pod;
// widget và mục Chia sẻ giữ mức riêng của chúng.
const { withPodfileProperties, withXcodeProject } = require('expo/config-plugins');
const MUC = '17.4';
module.exports = (config) => {
  config = withPodfileProperties(config, (c) => {
    c.modResults['ios.deploymentTarget'] = MUC;
    return c;
  });
  return withXcodeProject(config, (c) => {
    const ds = c.modResults.pbxXCBuildConfigurationSection();
    for (const k of Object.keys(ds)) {
      const b = ds[k].buildSettings;
      if (b && b.IPHONEOS_DEPLOYMENT_TARGET && parseFloat(b.IPHONEOS_DEPLOYMENT_TARGET) < 17) b.IPHONEOS_DEPLOYMENT_TARGET = MUC;
    }
    return c;
  });
};
