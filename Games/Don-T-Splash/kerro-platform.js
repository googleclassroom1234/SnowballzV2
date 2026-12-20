// Kerro: this copy has no Playgama Bridge, so Platform.js picks its built-in "local" adapter
// (saves through Store in localStorage). Ads are replaced: interstitials are skipped at once and
// rewarded offers pay out at once, so reward buttons keep working without a portal.
(function () {
  if (typeof Platform === 'undefined') return;
  var local = Platform.adapters.find(function (a) { return a.name === 'local'; });
  if (!local) return;
  local.interstitial = function () { return Promise.resolve(false); };
  local.rewarded = function () { return Promise.resolve(true); };
})();
