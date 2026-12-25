import { t } from "./i18n.js";
export default function Viewport({ children }) {
  return (
    <section id="view">
      <canvas />
      {children}
      <button
        className="float"
        id="open"
        aria-controls="catalog"
        title={t("catalog")}
      >
        <i data-lucide="panel-left-open"></i>
      </button>
      <div className="float" id="tools"></div>
      <button className="float" id="season"></button>
      <div id="coords" className="float"></div>
      <div className="float" id="zoom">
        <button title={t("out")} id="minus">
          <i data-lucide="minus"></i>
        </button>
        <button id="pct" title={t("reset")}>
          100%
        </button>
        <button title={t("in")} id="plus">
          <i data-lucide="plus"></i>
        </button>
        <hr />
        <button title={t("fit")} id="fit">
          <i data-lucide="maximize"></i>
        </button>
      </div>
      <div id="toast"></div>
    </section>
  );
}
