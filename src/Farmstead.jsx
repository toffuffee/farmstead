import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  Cog,
  Sprout,
  Fence,
  Lamp,
  Package,
  Armchair,
  Search,
  PanelLeftClose,
  DoorOpen,
  GitBranch,
  Languages,
  Upload,
  Download,
  ChevronDown,
  CloudCheck,
} from "lucide-react";
import { language, t } from "./i18n.js";
import Viewport from "./Viewport.jsx";
import { startEditor } from "./editor.js";
import "./style.css";

const categories = [
  ["buildings", House],
  ["machines", Cog],
  ["plants", Sprout],
  ["paths", Fence],
  ["decor", Lamp],
  ["markers", Package],
  ["furniture", Armchair],
];
const furnitureGroups = {
  seating: ["chair", "bench", "armchair", "couch"],
  tables: ["table", "long table"],
  storage: ["dresser", "bookcase"],
  beds: ["bed", "bed double", "bed child"],
  rugs: ["rug"],
  walls: ["painting", "window", "sconce"],
  lighting: ["lamp", "torch", "fireplace"],
  aquariums: ["fishtank"],
};
function furnitureGroup(type) {
  return (
    Object.keys(furnitureGroups).find((key) =>
      furnitureGroups[key].includes(type),
    ) ?? "otherFurniture"
  );
}
const normalize = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");

function Catalog({ editor }) {
  const [query, search] = useState("");
  const [category, select] = useState(
    editor.cat[editor.choice]?.furnitureType ? 6 : editor.room ? 1 : 0,
  );
  const [filter, setFilter] = useState("allFurniture");
  const list = useRef(null);
  useEffect(() => {
    list.current.scrollTop = 0;
  }, [query, category, filter]);
  const q = normalize(query.trim());
  const furnitureTab = !q && categories[category][0] === "furniture";
  const cards = Object.entries(editor.cat).filter(
    ([id, data]) =>
      data.cat &&
      (data.furnitureType || editor.available(id)) &&
      (!furnitureTab ||
        filter === "allFurniture" ||
        (filter === "placeHere"
          ? editor.available(id)
          : furnitureGroup(data.furnitureType) === filter)) &&
      (q
        ? normalize(
            [data.name, data.en, data.recipe, data.keywords, id].join(" "),
          ).includes(q)
        : data.cat === categories[category][0]),
  );
  return (
    <aside id="catalog">
      <div className="row">
        <h2>{t("catalog")}</h2>
        <button
          id="close"
          title={t("closeCatalog")}
          onClick={() => editor.collapse(true)}
        >
          <PanelLeftClose />
        </button>
      </div>
      <label className="search">
        <Search />
        <input
          id="search"
          type="search"
          value={query}
          placeholder={t("search")}
          onChange={(e) => search(e.target.value)}
        />
        <kbd>/</kbd>
      </label>
      <nav>
        {categories.map(([key, Icon], i) => (
          <button
            key={key}
            id={"cat" + i}
            title={t(key)}
            aria-label={t(key)}
            disabled={
              !!editor.room && (i === 0 || (i === 2 && !editor.growsPlants))
            }
            className={!q && category === i ? "active" : ""}
            onClick={() => {
              search("");
              select(i);
            }}
          >
            <Icon />
          </button>
        ))}
      </nav>
      {furnitureTab && (
        <select
          id="furniture-filter"
          aria-label={t("furnitureFilter")}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          {[
            "allFurniture",
            "placeHere",
            ...Object.keys(furnitureGroups),
            "otherFurniture",
          ].map((key) => (
            <option key={key} value={key}>
              {t(key)}
            </option>
          ))}
        </select>
      )}
      {cards.some(([id]) => id === "Farmhouse") && (
        <label className="house-level">
          {t("houseLevel")}
          <select
            id="house-level"
            value={editor.houseLevel}
            onChange={(event) =>
              editor.setHouseLevel(Number(event.target.value))
            }
          >
            {[0, 1, 2, 3].map((level) => (
              <option key={level} value={level}>
                {t("house" + level)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="row" id="section">
        {t(q ? "results" : categories[category][0])}
        <small>{cards.length}</small>
      </div>
      <div id="list" ref={list}>
        {!cards.length && t("empty")}
        {cards.map(([id, b]) => {
          const restriction =
            !b.furnitureType || editor.available(id)
              ? ""
              : t(
                  b.wall
                    ? "wallOnly"
                    : b.outdoorsOnly
                      ? "outdoorOnly"
                      : "indoorOnly",
                );
          const title = [
            editor.itemName(b),
            restriction,
            b.cat === "markers" && t("marker"),
            b.cost > 0 && b.cost + t("gold"),
            ...(b.materials || []).map(
              ([m, c, en]) => (language === "en" ? en : m) + " × " + c,
            ),
          ]
            .filter(Boolean)
            .join("\n");
          return (
            <button
              key={id}
              title={title}
              data-id={id}
              className={"card" + (id === editor.choice ? " chosen" : "")}
              onClick={() => editor.place(id)}
            >
              <div className="art">
                <img
                  loading="lazy"
                  alt=""
                  src={__GAME_BASE__ + editor.spriteFile(id) + ".png"}
                  width={b.w === 1 ? 36 : 68}
                />
              </div>
              <span>{editor.itemName(b)}</span>
              <small className={restriction ? "restricted" : undefined}>
                {restriction || b.w + " × " + b.h}
              </small>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

function Header({ editor }) {
  const next = t("languageName", language === "ru" ? "en" : "ru");
  return (
    <header>
      <div className="brand">
        <img alt="" src={__GAME_BASE__ + "s0.png"} />
        Farmstead
      </div>
      <button id="title" title={editor.name}>
        <b>{editor.name}</b>
        <ChevronDown />
      </button>
      <span className="space" />
      <span id="saved">
        <CloudCheck />
        {t(editor.saved ? "saved" : "full")}
      </span>
      {editor.url && (
        <a
          id="repository"
          href={editor.url}
          target="_blank"
          rel="noopener noreferrer"
          title={t("repository")}
        >
          <GitBranch />
          <span>Git</span>
        </a>
      )}
      <button id="language" title={next} aria-label={next}>
        <Languages />
        <b>{language.toUpperCase()}</b>
      </button>
      <button id="import" className="outline" title={t("load")}>
        <Upload />
        <span>{t("load")}</span>
      </button>
      <button id="export" className="primary" title={t("export")}>
        <Download />
        <span>{t("export")}</span>
        <ChevronDown />
      </button>
    </header>
  );
}

function LocationPicker({ editor }) {
  return (
    <label id="location" className="float" title={t("location")}>
      <DoorOpen />
      <select
        aria-label={t("location")}
        value={editor.room}
        onChange={(e) => editor.enter(e.target.value)}
      >
        <option value="">{t("farmOutside")}</option>
        {editor.rooms.map(({ id, name }) => (
          <option value={id} key={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Farmstead() {
  const [editor, setEditor] = useState(null);
  const [error, fail] = useState(null);
  useEffect(() => {
    startEditor(setEditor)
      .catch((e) => {
        console.error(e);
        fail(e.message);
      })
      .finally(() => {
        document.getElementById("root").inert = false;
        const boot = document.getElementById("boot");
        if (!boot) return;
        boot.classList.add("ready");
        setTimeout(() => boot.remove(), 200);
      });
  }, []);
  if (error)
    return (
      <section className="setup">
        <h1>Farmstead</h1>
        <p>{t("setup")}</p>
        <code>{error}</code>
      </section>
    );
  return (
    <>
      <Header editor={editor || {}} />
      <main>
        <button
          id="backdrop"
          tabIndex="-1"
          aria-hidden="true"
          onClick={() => editor.collapse(true)}
        />
        {editor && <Catalog key={editor.room} editor={editor} />}
        <Viewport>{editor && <LocationPicker editor={editor} />}</Viewport>
      </main>
      <footer>{t("fanNotice")}</footer>
      <dialog />
      <input hidden type="file" id="file" />
    </>
  );
}
createRoot(document.getElementById("root")).render(<Farmstead />);
