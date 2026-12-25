// jsdom does not implement a few scroll APIs used by the player;
// stub them so rendering the full App in tests stays quiet.
if (typeof Element !== "undefined") {
  Element.prototype.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  HTMLElement.prototype.scrollTo = () => {};
}
