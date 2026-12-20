// Kerro: local stand-in for the RHM ads API. No ad network is loaded.
// Init still reports success so the game starts; ad calls report "no ad".
function InitSDKJs() {
    setTimeout(function () {
        LoadRewardedAdsJs();
        myGameInstance.SendMessage('RHMAdsManager', 'InitSucceed', 'local');
    }, 0);
}

function CallInterstitialAdsJs() {}

function LoadRewardedAdsJs() {
    RewardedAdsNotLoaded();
}

function CallRewardedAdsJs() {
    RewardedAdsDismissed();
}

function RewardedAdsLoaded() {
    myGameInstance.SendMessage('RHMAdsManager', 'isRewardedAdsLoaded', 'true');
}

function RewardedAdsNotLoaded() {
    myGameInstance.SendMessage('RHMAdsManager', 'isRewardedAdsLoaded', 'false');
}

function RewardedAdsDismissed() {
    myGameInstance.SendMessage('RHMAdsManager', 'RewardedAdsFailed');
}

function RewardSuccessful() {
    myGameInstance.SendMessage('RHMAdsManager', 'RewardedAdsSuccessfull');
}

function pauseGameBeforeAds() {
    myGameInstance.SendMessage('RHMAdsManager', 'pauseGame');
}

function resumeGameAfterAds() {
    myGameInstance.SendMessage('RHMAdsManager', 'resumeGame');
}
