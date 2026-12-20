/*1797735732,,JIT Construction: v1060048960,en_GB*/

/**
 * Copyright (c) 2017-present, Facebook, Inc. All rights reserved.
 *
 * You are hereby granted a non-exclusive, worldwide, royalty-free license to use,
 * copy, modify, and distribute this software in source code or binary form for use
 * in connection with the web services and APIs provided by Facebook.
 *
 * As with any software that integrates with the Facebook platform, your use of
 * this software is subject to the Facebook Platform Policy
 * [http://developers.facebook.com/policy/]. This copyright notice shall be
 * included in all copies or substantial portions of the software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
 * FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
 * COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
 * IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
 * CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
(function _(e,t,n,r,o){var a=window.console;if(a&&Math.floor(new Date().getTime()/1e3)-t>10080*60&&a.warn("The Facebook JSSDK is more than 7 days old."),!window[n]&&window.JSON){for(var i=window,l={replay:function(){for(var e=function(){var e=window[n];l.calls[t][0].split(".").forEach(function(t){return e=e[t]}),e.apply(null,l.calls[t][1])},t=0;t<l.calls.length;t++)e();l.calls=[]},calls:[],opts:null},s=i[n]={__buffer:l,getUserID:function(){return""},getAuthResponse:function(){return null},getAccessToken:function(){return null},init:function(e){s.__buffer.opts=e}},u=0;u<r.length;u++){var c=r[u];if(!(c in s)){for(var d=c.split("."),m=d.pop(),p=s,f=0;f<d.length;f++)p=p[d[f]]||(p[d[f]]={});p[m]=(function(e){if(e!=="init")return function(){s.__buffer.calls.push([e,Array.prototype.slice.call(arguments)])}})(c)}}var g=document.createElement("script");g.src=e,g.async=!0,o&&(g.crossOrigin="anonymous");var h=document.getElementsByTagName("script")[0];h.parentNode&&h.parentNode.insertBefore(g,h)}})("https:\/\/connect.facebook.net\/en_GB\/all.js?hash=db6488fb35bd3fbdcca1caefa5153c61", 1797735732, "FB", ["AppEvents.EventNames","AppEvents.ParameterNames","AppEvents.activateApp","AppEvents.clearAppVersion","AppEvents.clearUserID","AppEvents.getAppVersion","AppEvents.getUserID","AppEvents.logEvent","AppEvents.logPageView","AppEvents.logPurchase","AppEvents.setAppVersion","AppEvents.setUserID","AppEvents.updateUserProperties","Canvas.Plugin.showPluginElement","Canvas.Plugin.hidePluginElement","Canvas.Prefetcher.addStaticResource","Canvas.Prefetcher.setCollectionMode","Canvas.getPageInfo","Canvas.scrollTo","Canvas.setAutoGrow","Canvas.setDoneLoading","Canvas.setSize","Canvas.setUrlHandler","Canvas.startTimer","Canvas.stopTimer","Event.subscribe","Event.unsubscribe","XFBML.parse","addFriend","api","getAccessToken","getAuthResponse","getLoginStatus","getUserID","init","login","logout","publish","share","ui"], true);