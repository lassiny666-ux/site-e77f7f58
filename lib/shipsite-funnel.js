// The selling funnel's one delegate (platform contract, lib/shipsite-funnel.d.ts;
// emitted by scripts/emit-funnel-runtime.mjs for builds where the platform's
// FUNNEL_RUNTIME_SOURCE generator has not run). The first install on a page wins.

export const eventAliases = {
  paywall: "paywall_shown",
  paywallShow: "paywall_shown",
  cta: "cta_click",
  buy: "cta_click",
  checkout: "cta_click",
};

const HEX16 = /^[0-9a-f]{16}$/;
const REF_KEY = "shipsite_sfr";

function marks(el) {
  return {
    moment: el.getAttribute("data-shipsite-moment") || el.getAttribute("data-shipsite-where") || "",
    offer: el.getAttribute("data-shipsite-offer") || "",
    product: el.getAttribute("data-product") || "",
    experiment: el.getAttribute("data-experiment") || "",
    variant: el.getAttribute("data-shipsite-variant") || el.getAttribute("data-variant") || "",
  };
}

function propsOf(el) {
  const { moment, offer, product, experiment, variant } = marks(el);
  const props = {};
  if (moment) props.moment = moment;
  if (offer) props.offer_id = offer;
  if (product) props.product = product;
  if (experiment) props.experiment = experiment;
  if (variant) props.variant = variant;
  return props;
}

export function installShipsiteFunnel(track, mayReport) {
  const w = typeof window === "undefined" ? null : window;
  if (!w || typeof track !== "function") return null;
  if (w.__shipsiteFunnel) return w.__shipsiteFunnel;
  const canLink = () => {
    try {
      return typeof mayReport === "function" ? Boolean(mayReport()) && w.__shipsiteFunnelLinkAllowed?.() === true : false;
    } catch {
      return false;
    }
  };

  // A checkout reference arrives on the return URL (?sfr=16 hex). Kept only for
  // a visit that may be linked, first-party, and never in aggregate mode.
  let ref = "";
  try {
    const fromUrl = new URLSearchParams(w.location.search).get("sfr") || "";
    const kept = sessionStorage.getItem(REF_KEY) || "";
    if (HEX16.test(fromUrl) && canLink()) {
      ref = fromUrl;
      sessionStorage.setItem(REF_KEY, ref);
      if (w.history?.replaceState) {
        const url = new URL(w.location.href);
        url.searchParams.delete("sfr");
        w.history.replaceState(null, "", url.toString());
      }
    } else if (HEX16.test(kept) && canLink()) {
      ref = kept;
    } else {
      try {
        sessionStorage.removeItem(REF_KEY);
      } catch {
        /* not kept */
      }
    }
  } catch {
    /* no storage, no ref */
  }

  const seen = new WeakSet();
  let io = null;
  function reportShown(el) {
    if (seen.has(el)) return;
    seen.add(el);
    track("paywall_shown", propsOf(el));
  }
  function scan(rootNode) {
    const nodes = (rootNode || document).querySelectorAll?.("[data-shipsite-paywall]");
    if (!nodes) return;
    for (const el of nodes) {
      if (io) io.observe(el);
      else reportShown(el);
    }
  }
  function install() {
    if (typeof IntersectionObserver !== "function") {
      scan(document);
      return;
    }
    io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) reportShown(entry.target);
      },
      { threshold: 0.2 },
    );
    scan(document);
  }
  install();

  // React adds paywall cards after mount; watch for them.
  const watcher = new MutationObserver((changes) => {
    for (const change of changes) {
      for (const node of change.addedNodes || []) {
        if (node.nodeType !== 1) continue;
        if (node.matches?.("[data-shipsite-paywall]")) (io ? io.observe(node) : reportShown(node));
        scan(node);
      }
    }
  });
  watcher.observe(document.documentElement, { subtree: true, childList: true });

  // One paid choice pressed: report before the browser leaves for checkout.
  document.addEventListener(
    "click",
    (event) => {
      const el = event.target?.closest?.("[data-shipsite-cta]");
      if (!el) return;
      track("cta_click", propsOf(el));
    },
    true,
  );

  const delegate = {
    get ref() {
      return ref;
    },
    refresh() {
      scan(document);
    },
    stop() {
      try {
        watcher.disconnect();
        io?.disconnect();
      } catch {
        /* already gone */
      }
    },
  };
  w.__shipsiteFunnel = delegate;
  return delegate;
}
