import { Button } from "@/components/ui/button";
import type { LanguagePack } from "@/lib/murmur/types";
import { useState } from "react";

type BodyMapProps = {
  pack: LanguagePack;
  selected?: string | undefined;
  onSelect: (locationKey: string) => void;
};

export function BodyMap({ pack, selected, onSelect }: BodyMapProps) {
  const [side, setSide] = useState<"front" | "back">("front");
  const labels = pack.options.location;

  const handleKey = (e: React.KeyboardEvent, key: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(key);
    }
  };

  return (
    <div className="body-map-wrapper">
      <div className="body-map-side-controls" role="group" aria-label="Body view">
        <Button
          type="button"
          variant="outline"
          className={side === "front" ? "body-map-side-selected" : ""}
          aria-pressed={side === "front"}
          onClick={() => setSide("front")}
        >
          Front
        </Button>
        <Button
          type="button"
          variant="outline"
          className={side === "back" ? "body-map-side-selected" : ""}
          aria-pressed={side === "back"}
          onClick={() => setSide("back")}
        >
          Back
        </Button>
      </div>
      <div className="body-map-stage">
        <svg
          viewBox="0 0 220 270"
          className="body-map-svg"
          role="img"
          aria-label={pack.questions.location}
        >
          {/* Head & Neck */}
          <circle
            cx="110"
            cy="38"
            r="24"
            className={`body-zone ${selected === "head" ? "body-zone-active" : ""}`}
            onClick={() => onSelect("head")}
            onKeyDown={(e) => handleKey(e, "head")}
            role="button"
            tabIndex={0}
            aria-label={labels["head"] ?? "Head"}
          />
          <rect x="98" y="61" width="24" height="12" rx="4" className="body-silhouette" />

          <path
            d="M54 84 C54 74 66 72 78 72 L142 72 C154 72 166 74 166 84 L176 146 C177 153 171 158 164 158 C158 158 154 153 153 146 L146 98 L146 172 L74 172 L74 98 L67 146 C66 153 62 158 56 158 C49 158 43 153 44 146 Z"
            className="body-silhouette"
          />

          {side === "front" ? (
            <>
              <rect
                x="76"
                y="75"
                width="68"
                height="46"
                rx="12"
                className={`body-zone ${selected === "chest" ? "body-zone-active" : ""}`}
                onClick={() => onSelect("chest")}
                onKeyDown={(e) => handleKey(e, "chest")}
                role="button"
                tabIndex={0}
                aria-label={labels["chest"] ?? "Chest"}
              />
              <rect
                x="78"
                y="125"
                width="64"
                height="44"
                rx="12"
                className={`body-zone ${selected === "stomach" ? "body-zone-active" : ""}`}
                onClick={() => onSelect("stomach")}
                onKeyDown={(e) => handleKey(e, "stomach")}
                role="button"
                tabIndex={0}
                aria-label={labels["stomach"] ?? "Stomach"}
              />
              <text x="110" y="102" textAnchor="middle" className="body-zone-text">{labels["chest"] ?? "Chest"}</text>
              <text x="110" y="151" textAnchor="middle" className="body-zone-text">{labels["stomach"] ?? "Stomach"}</text>
            </>
          ) : (
            <>
              <rect
                x="76"
                y="78"
                width="68"
                height="88"
                rx="12"
                className={`body-zone ${selected === "back" ? "body-zone-active" : ""}`}
                onClick={() => onSelect("back")}
                onKeyDown={(e) => handleKey(e, "back")}
                role="button"
                tabIndex={0}
                aria-label={labels["back"] ?? "Back"}
              />
              <text x="110" y="125" textAnchor="middle" className="body-zone-text">{labels["back"] ?? "Back"}</text>
            </>
          )}

          {/* Legs */}
          <rect x="76" y="175" width="28" height="80" rx="12" className="body-silhouette" />
          <rect x="116" y="175" width="28" height="80" rx="12" className="body-silhouette" />

          {/* Subtle zone labels */}
          <text x="110" y="43" textAnchor="middle" className="body-zone-text">
            {labels["head"] ?? "Head"}
          </text>
        </svg>
      </div>

      <div className="option-grid">
        {Object.entries(labels).map(([key, label]) => (
          <Button
            key={key}
            type="button"
            variant={selected === key ? "default" : "outline"}
            className={`murmur-option-btn ${selected === key ? "murmur-option-selected" : ""}`}
            onClick={() => onSelect(key)}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}
