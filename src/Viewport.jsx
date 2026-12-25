export default function Viewport({ children }) {
  return (
    <section id="view">
      <canvas />
      {children}
      <button
        className="float"
        id="open"
        aria-controls="catalog"
        title="Каталог"
      >
        <i data-lucide="panel-left-open"></i>
      </button>
      <div className="float" id="tools"></div>
      <button className="float" id="season"></button>
      <div id="coords" className="float"></div>
      <div className="float" id="zoom">
        <button title="Уменьшить" id="minus">
          <i data-lucide="minus"></i>
        </button>
        <button id="pct" title="Исходный масштаб">
          100%
        </button>
        <button title="Увеличить" id="plus">
          <i data-lucide="plus"></i>
        </button>
        <hr />
        <button title="Вписать карту (F)" id="fit">
          <i data-lucide="maximize"></i>
        </button>
      </div>
      <div id="toast"></div>
    </section>
  );
}
