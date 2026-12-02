import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url:'http://localhost', pretendToBeVisual:true});
for (const name of ['window','document','navigator','HTMLElement','Element','Node','DocumentFragment','MutationObserver','Event','KeyboardEvent','MouseEvent','getComputedStyle']) {
  Object.defineProperty(globalThis, name, {configurable:true, value:dom.window[name]});
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.ResizeObserver = class {observe(){} unobserve(){} disconnect(){}};
window.ResizeObserver = globalThis.ResizeObserver;
window.matchMedia = globalThis.matchMedia = query => ({media:query, matches:query.includes('max-width'), addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});
window.HTMLElement.prototype.scrollIntoView = function() {};
// JSDOM has no layout engine. Supply visibility geometry only for focus algorithms.
window.HTMLElement.prototype.getClientRects = function() {
  return this.closest('[hidden],[inert],[style*="display: none"]') ? [] : [{width:100,height:30,top:0,left:0,right:100,bottom:30}];
};
