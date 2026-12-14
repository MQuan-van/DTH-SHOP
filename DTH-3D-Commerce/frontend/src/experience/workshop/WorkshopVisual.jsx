export default function WorkshopVisual({ mode }) {
  return (
    <div className="workshop-visual" data-mode={mode} aria-hidden="true">
      <figure className="workshop-visual-plane workshop-visual-plane--ride">
        <img src="/discovery174/afterhours-640.webp"
          srcSet="/discovery174/afterhours-640.webp 640w, /discovery174/afterhours-1280.webp 1280w"
          sizes="(max-width: 736px) 90vw, 48vw" width="1280" height="1707" alt="" decoding="async" />
        <figcaption>Yamaha NVX</figcaption>
      </figure>
      <figure className="workshop-visual-plane workshop-visual-plane--part">
        <img src="/previews/spatial25-stills/ohlins-ttx-0262d0bd.png" width="352" height="352" alt="" decoding="async" />
        <figcaption>Ohlins TTX</figcaption>
      </figure>
    </div>
  );
}
