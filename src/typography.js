// Keep Russian prepositions with the word they introduce.
const prepositionSpace = /(^|[^\p{L}\p{N}_-])(в|во|к|ко|с|со|у|о|об|обо|от|ото|до|за|на|по|из|изо|для|без|при|под|подо|над|надо|перед|через|про|между|из-за|из-под)[ \t]+(?=["«„(]*[\p{L}\p{N}])/giu;
const skip = 'script, style, noscript, template, code, pre, svg, select, textarea, [contenteditable]';

function protectText(node) {
  const formatted = node.data.replace(prepositionSpace, '$1$2\u00a0');
  if (formatted !== node.data) node.data = formatted;
}

function protectBranch(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    if (node.parentElement && !node.parentElement.closest(skip)) protectText(node);
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE || node.closest(skip)) return;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: child => child.nodeType === Node.ELEMENT_NODE
      ? (child.matches(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP)
      : NodeFilter.FILTER_ACCEPT,
  });
  while (walker.nextNode()) protectText(walker.currentNode);
}

protectBranch(document.body);
new MutationObserver(changes => {
  for (const change of changes) {
    if (change.type === 'characterData') protectBranch(change.target);
    else for (const node of change.addedNodes) protectBranch(node);
  }
}).observe(document.body, { childList: true, characterData: true, subtree: true });
