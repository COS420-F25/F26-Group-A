import { Fragment, useRef } from "react";
import { DAYS, hourLabel, slotId } from "@utils/slots";

const IF_NEEDED_STYLE = {
  background: "var(--sv-surface)",
  border: "1px dashed var(--sv-accent)",
};

export default function AvailabilityGrid({
  startHour,
  endHour,
  value,
  ifNeededValue = new Set(),
  onChange,
  disabled = false,
  mode,
}) {
  const latestVal = useRef(value);
  latestVal.current = value;
  const latestIfNeeded = useRef(ifNeededValue);
  latestIfNeeded.current = ifNeededValue;
  const dragAction = useRef(null);

  const hours = Array.from({ length: Math.max(0, endHour - startHour) }, (_, i) => startHour + i);

  function determineAction(slot) {
    if (mode === "paint" || mode === "ifNeeded" || mode === "erase") return mode === "paint" ? "available" : mode;
    return latestVal.current.has(slot) ? "erase" : "available";
  }

  function applySlot(slot, action) {
    const nextAvail = new Set(latestVal.current);
    const nextIfNeeded = new Set(latestIfNeeded.current);
    nextAvail.delete(slot);
    nextIfNeeded.delete(slot);
    if (action === "available") nextAvail.add(slot);
    if (action === "ifNeeded") nextIfNeeded.add(slot);
    latestVal.current = nextAvail;
    latestIfNeeded.current = nextIfNeeded;
    onChange(nextAvail, nextIfNeeded);
  }

  const slotFromTarget = (el) => el?.closest?.("[data-slot]")?.dataset.slot ?? null;

  function handlePointerDown(e) {
    if (disabled) return;
    const slot = slotFromTarget(e.target);
    if (!slot) return;
    dragAction.current = determineAction(slot);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    applySlot(slot, dragAction.current);
  }

  function handlePointerMove(e) {
    if (!dragAction.current) return;
    const slot = slotFromTarget(document.elementFromPoint(e.clientX, e.clientY));
    if (slot) applySlot(slot, dragAction.current);
  }

  function handleClick(e) {
    if (disabled || e.detail !== 0) return;
    const slot = e.currentTarget.dataset.slot;
    applySlot(slot, determineAction(slot));
  }

  return (
    <div className="sv-grid-wrap">
      <div
        role="group"
        aria-label="Weekly availability chart"
        className="sv-grid"
        data-disabled={disabled ? "true" : undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => { dragAction.current = null; }}
        onPointerCancel={() => { dragAction.current = null; }}
      >
        <div />
        {DAYS.map((day) => <div key={day} className="sv-grid-day">{day}</div>)}
        {hours.map((hour) => (
          <Fragment key={hour}>
            <div className="sv-grid-time">{hourLabel(hour)}</div>
            {DAYS.map((day) => {
              const slot = slotId(day, hour);
              const isAvailable = value.has(slot);
              const isIfNeeded = ifNeededValue.has(slot);
              return (
                <button
                  key={slot}
                  type="button"
                  className="sv-cell"
                  data-slot={slot}
                  data-on={isAvailable ? "true" : undefined}
                  data-if-needed={isIfNeeded ? "true" : undefined}
                  style={isIfNeeded ? IF_NEEDED_STYLE : undefined}
                  aria-pressed={isAvailable || isIfNeeded}
                  aria-label={`${day} ${hourLabel(hour)}`}
                  onClick={handleClick}
                />
              );
            })}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
