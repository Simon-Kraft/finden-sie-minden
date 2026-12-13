import type { SavedGame } from "../storage";
import { loadSoloRecords, loadDaily } from "../storage";
import { todayString } from "../../engine";
import { regions, type RegionId } from "../../config";
import { TITLE, useI18n } from "../i18n";
import { Flag } from "./RegionScreen";

export type MenuTarget = "region" | "resume" | "multi" | "online" | "solo" | "daily" | "grid" | "rules";

export function MenuScreen({ region, saved, onlineCode, onSelect }: { region: RegionId; saved: SavedGame | null; onlineCode: string | null; onSelect: (t: MenuTarget) => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const records = loadSoloRecords(region);
  const best = records.find((r) => r.reachedEnd);
  const daily = loadDaily(region, todayString());
  const savedInfo = saved
    ? saved.state.setup.mode === "solo"
      ? t("menu.resumeSolo", { n: saved.state.round })
      : t("menu.resumeMulti", { names: saved.state.players.map((p) => p.name).join(", "), n: saved.state.round })
    : null;
  return (
    <div className="screen menu">
      <div className="menu-card panel">
        <div className="label">{t("menu.kicker")}</div>
        <h1 className="title">{TITLE}</h1>
        <div className="menu-region">
          <span className="label">{t("menu.map")}</span>
          <Flag region={region} />
          <strong className="menu-region-name">{i18n.regionLabel(region).toUpperCase()}</strong>
          <button className="btn small" onClick={() => onSelect("region")} title={t("menu.changeMapTitle")}>
            {t("menu.changeMap")}
          </button>
        </div>
        <p className="tagline">{t("menu.tagline")}</p>
        <nav className="menu-list">
          {saved && saved.state.phase !== "end" && (
            <button className="btn primary big" onClick={() => onSelect("resume")}>
              {t("menu.resume")} <span className="muted small">{savedInfo}</span>
            </button>
          )}
          {onlineCode && (
            <button className="btn primary big" onClick={() => onSelect("online")}>
              {t("menu.onlineBack", { code: onlineCode })}
            </button>
          )}
          <button className="btn big" onClick={() => onSelect("multi")}>
            {t("menu.multi")} <span className="muted small">{t("menu.multiSub")}</span>
          </button>
          <button className="btn big" onClick={() => onSelect("online")}>
            {t("menu.online")} <span className="muted small">{t("menu.onlineSub")}</span>
          </button>
          <button className="btn big" onClick={() => onSelect("solo")}>
            {t("menu.solo")} <span className="muted small">{best ? t("menu.soloBest", { n: best.rounds }) : t("menu.soloSub")}</span>
          </button>
          <button className="btn big" onClick={() => onSelect("daily")}>
            {t("menu.daily")} <span className="muted small">{daily ? t("menu.dailyToday", { n: daily.total }) : t("menu.dailySub")}</span>
          </button>
          <button className="btn big" onClick={() => onSelect("grid")}>
            {t("menu.grid")} <span className="muted small">{t("menu.gridSub")}</span>
          </button>
          <button className="btn big" onClick={() => onSelect("rules")}>
            {t("menu.rules")}
          </button>
        </nav>
        <p className="credits muted small">{t("menu.credits", { n: regions[region].places.length })}</p>
      </div>
    </div>
  );
}
