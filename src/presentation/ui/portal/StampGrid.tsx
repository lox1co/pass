import type { CSSProperties } from "react";
import { plural } from "../shared/format";

const TILTS = [-9, 5, -4, 11, -6, 8, -12, 3, 7, -3];

const columnsFor = (required: number): number => {
  if (required <= 4) return required;
  if (required === 6 || required === 9) return 3;
  if (required === 8) return 4;
  if (required <= 10) return 5;
  return required <= 24 ? 6 : 10;
};

export const StampGrid = ({ balance, required }: { balance: number; required: number }) => (
  <div
    className="stamps"
    role="img"
    aria-label={`${plural(balance, "sello", "sellos")} de ${required}`}
    style={{ "--columns": columnsFor(required) } as CSSProperties}
  >
    {Array.from({ length: required }, (_, index) => (
      <span
        key={index}
        className={index < balance ? "stamp filled" : "stamp"}
        style={{ "--tilt": `${TILTS[index % TILTS.length] ?? 0}deg` } as CSSProperties}
      >
        {index < balance ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        ) : (
          index + 1
        )}
      </span>
    ))}
  </div>
);
