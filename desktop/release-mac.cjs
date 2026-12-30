// Use on the actual release source with electron-builder --config release-mac.cjs --mac dir --arm64
const pkg = require('./package.json');
if (!process.env.RELEASE_VERSION || pkg.version !== process.env.RELEASE_VERSION)
  throw new Error('Check out the matching release source before packaging.');
if (!process.env.CSC_NAME) throw new Error('Set CSC_NAME to your Developer ID Application signing identity.');
module.exports = {
  ...pkg.build,
  forceCodeSigning:true,
  mac:{...pkg.build.mac, hardenedRuntime:true, notarize:false, target:['dir']}
};
