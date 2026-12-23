import React, { useMemo, useState } from 'react';
import { DLC1_PINS } from '../data/hardwareData';
import { DlcPinSpec } from '../types';

function roleFill(role: DlcPinSpec['wireRole'], selected: boolean): string {
  if (selected) return '#1d4e6b';
  switch (role) {
    case 'power':
      return '#fef2f2';
    case 'ground':
      return '#f1f5f9';
    case 'kline':
      return '#ebf2f6';
    case 'lline':
      return '#fffbeb';
    case 'blink':
      return '#f0fdf4';
    default:
      return '#f8fafc';
  }
}

function roleStroke(role: DlcPinSpec['wireRole'], selected: boolean): string {
  if (selected) return '#163d54';
  switch (role) {
    case 'power':
      return '#b91c1c';
    case 'ground':
      return '#475569';
    case 'kline':
      return '#1d4e6b';
    case 'lline':
      return '#b45309';
    case 'blink':
      return '#15803d';
    default:
      return '#cbd5e1';
  }
}

function roleText(role: DlcPinSpec['wireRole'], selected: boolean): string {
  if (selected) return '#ffffff';
  switch (role) {
    case 'power':
      return '#991b1b';
    case 'ground':
      return '#334155';
    case 'kline':
      return '#163d54';
    case 'lline':
      return '#92400e';
    case 'blink':
      return '#166534';
    default:
      return '#64748b';
  }
}

export const PinoutGuideView: React.FC = () => {
  const [selectedPinId, setSelectedPinId] = useState<string>('OP2');
  const [showOnlyMapped, setShowOnlyMapped] = useState(false);

  const selectedPin = useMemo(() => {
    return DLC1_PINS.find((p) => p.id === selectedPinId) || DLC1_PINS[0];
  }, [selectedPinId]);

  const tablePins = useMemo(() => {
    if (!showOnlyMapped) return DLC1_PINS;
    return DLC1_PINS.filter((p) => p.obd2Pin !== undefined || p.wireRole === 'blink');
  }, [showOnlyMapped]);

  const getPinCoords = (pin: DlcPinSpec) => {
    const startX = 48;
    const stepX = 52;
    const startY = 66;
    const stepY = 56;
    return {
      x: startX + (pin.col - 1) * stepX,
      y: startY + (pin.row - 1) * stepY,
    };
  };

  return (
    <div className="space-y-6">
      {/* Hardware Reality Notice (clean hairline card, no left accent stripe) */}
      <div className="bg-surface border border-border-hairline rounded-lg p-6">
        <h2 className="text-lg font-semibold text-ink">1999 Toyota HZJ105 — 22-Pin DLC1 to Mini VCI J2534 Guide</h2>
        <p className="text-sm text-ink-secondary mt-1.5 max-w-4xl leading-relaxed">
          The 1999 HZJ105 houses the rectangular <strong className="font-semibold text-ink">22-pin DLC1</strong> check connector in the engine bay. Because the 1HZ 4.2L diesel uses a <strong className="font-semibold text-ink">mechanical rotary injection pump</strong>, confirm with a flashlight whether the <span className="font-mono text-xs">OP2</span> serial K-line cavity actually holds a brass pin on your chassis before chasing ECU timeouts. Auxiliary modules (ABS, SRS, immobilizer) vary by market and trim; base trucks without serial K-line still support dash blink codes via <span className="font-mono text-xs">TE1–E1</span> and <span className="font-mono text-xs">TC–E1</span>.
        </p>
      </div>

      {/* Interactive SVG Diagram + Selected Pin Details */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-6 items-stretch">
        <section className="bg-surface border border-border-hairline rounded-lg p-5 overflow-x-auto">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">Interactive Connector & Adapter Schematic</h3>
              <p className="text-xs text-ink-muted mt-0.5">Click any pin in the 22-pin DLC1 face to inspect voltage, adapter continuity, and HZJ105 notes.</p>
            </div>
          </div>

          <svg
            viewBox="0 0 880 265"
            className="w-full min-w-[680px] h-auto select-none"
            role="img"
            aria-label="Toyota 22-pin DLC1 to 16-pin OBD2 adapter wiring schematic"
          >
            {/* DLC1 Housing */}
            <rect x="18" y="28" width="448" height="206" rx="10" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
            <rect x="200" y="18" width="84" height="14" rx="3" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.2" />
            <text x="242" y="13" textAnchor="middle" fontSize="10" fontFamily="Plus Jakarta Sans, sans-serif" fill="#475569" fontWeight="600">
              LOCKING TAB (TOP)
            </text>
            <text x="34" y="48" fontSize="11" fontFamily="Plus Jakarta Sans, sans-serif" fill="#1e293b" fontWeight="600">
              Toyota 22-Pin DLC1 (Engine Bay, Face View)
            </text>

            {/* Wiring Harness Lines DLC1 -> OBD2 */}
            <g fill="none" strokeLinecap="round">
              {/* +B -> Pin 16 */}
              <path
                d="M 196 142 C 260 250, 560 250, 620 202"
                stroke={selectedPinId === '+B' ? '#991b1b' : '#dc2626'}
                strokeWidth={selectedPinId === '+B' ? 3 : 1.75}
                strokeDasharray={selectedPinId === '+B' ? undefined : 'none'}
                opacity={selectedPinId === '+B' ? 1 : 0.72}
              />
              {/* E1 -> Pin 4/5 */}
              <path
                d="M 174 66 C 350 26, 520 50, 620 112"
                stroke="#475569"
                strokeWidth={selectedPinId === 'E1' ? 3 : 1.75}
                opacity={selectedPinId === 'E1' ? 1 : 0.72}
              />
              {/* OP2 -> Pin 7 */}
              <path
                d="M 122 142 C 290 236, 520 182, 620 156"
                stroke="#1d4e6b"
                strokeWidth={selectedPinId === 'OP2' ? 3.2 : 2}
                opacity={selectedPinId === 'OP2' ? 1 : 0.85}
              />
              {/* OP3 -> Pin 15 */}
              <path
                d="M 122 198 C 310 222, 505 220, 620 180"
                stroke="#b45309"
                strokeWidth={selectedPinId === 'OP3' ? 2.6 : 1.3}
                strokeDasharray="5 4"
                opacity={selectedPinId === 'OP3' ? 1 : 0.7}
              />
            </g>

            {/* DLC1 Pin Buttons */}
            {DLC1_PINS.map((pin) => {
              const { x, y } = getPinCoords(pin);
              const isSelected = pin.id === selectedPinId;
              return (
                <g
                  key={pin.id}
                  onClick={() => setSelectedPinId(pin.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={x - 21}
                    y={y - 16}
                    width="42"
                    height="32"
                    rx="4"
                    fill={roleFill(pin.wireRole, isSelected)}
                    stroke={roleStroke(pin.wireRole, isSelected)}
                    strokeWidth={isSelected ? 2 : 1.2}
                  />
                  <text
                    x={x}
                    y={y + 4}
                    textAnchor="middle"
                    fontSize="11"
                    fontFamily="IBM Plex Mono, monospace"
                    fontWeight="600"
                    fill={roleText(pin.wireRole, isSelected)}
                  >
                    {pin.label}
                  </text>
                </g>
              );
            })}

            {/* OBD2 16-Pin Mini VCI Side */}
            <rect x="612" y="48" width="248" height="178" rx="10" fill="#ffffff" stroke="#64748b" strokeWidth="1.5" />
            <text x="736" y="72" textAnchor="middle" fontSize="11.5" fontFamily="Plus Jakarta Sans, sans-serif" fill="#111827" fontWeight="600">
              16-Pin OBD2 → Mini VCI J2534
            </text>
            <text x="736" y="87" textAnchor="middle" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill="#64748b">
              MVCI32.dll (32-bit x86)
            </text>

            {/* Key OBD2 Pins */}
            {[
              { y: 112, label: 'Pin 4 & 5', desc: 'Ground (← DLC1 E1)', color: '#475569', bg: '#f1f5f9', id: 'E1' },
              { y: 156, label: 'Pin 7', desc: 'K-Line / SIL (← OP2)', color: '#1d4e6b', bg: '#ebf2f6', id: 'OP2' },
              { y: 180, label: 'Pin 15', desc: 'L-Line Opt. (← OP3)', color: '#b45309', bg: '#fffbeb', id: 'OP3' },
              { y: 202, label: 'Pin 16', desc: '+12V Batt (← DLC1 +B)', color: '#991b1b', bg: '#fef2f2', id: '+B' },
            ].map((row) => (
              <g
                key={row.label}
                onClick={() => setSelectedPinId(row.id)}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x="624"
                  y={row.y - 11}
                  width="224"
                  height="22"
                  rx="4"
                  fill={selectedPinId === row.id ? '#1d4e6b' : row.bg}
                  stroke={row.color}
                  strokeWidth={selectedPinId === row.id ? 1.5 : 0.8}
                />
                <text
                  x="634"
                  y={row.y + 4}
                  fontSize="10.5"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                  fill={selectedPinId === row.id ? '#ffffff' : row.color}
                >
                  {row.label}
                </text>
                <text
                  x="706"
                  y={row.y + 4}
                  fontSize="10"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fill={selectedPinId === row.id ? '#e2e8f0' : '#334155'}
                >
                  {row.desc}
                </text>
              </g>
            ))}

            {/* Legend */}
            <text x="20" y="254" fontSize="10" fontFamily="Plus Jakarta Sans, sans-serif" fill="#64748b">
              Solid lines = Essential adapter wires (+B, E1, OP2) · Dashed line = Optional L-line (OP3) · Green pins = Manual blink-code jump terminals (TE1, TC, TS)
            </text>
          </svg>
        </section>

        {/* Focused Pin Detail Panel */}
        <aside className="bg-surface border border-border-hairline rounded-lg p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="border-b border-border-hairline pb-3">
              <div className="text-xs text-ink-muted">Selected DLC1 Terminal</div>
              <div className="text-2xl font-bold font-mono text-accent mt-0.5">{selectedPin.label}</div>
              <div className="text-sm font-medium text-ink mt-1">{selectedPin.functionName}</div>
            </div>

            <dl className="space-y-3 text-xs">
              <div>
                <dt className="text-ink-muted">OBD2 16-Pin Mapping</dt>
                <dd className="text-ink font-mono font-medium mt-0.5">
                  {selectedPin.obd2Pin ? `Pin ${selectedPin.obd2Pin}` : 'Not mapped to OBD2'}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Expected Voltage (Key ON, Engine OFF)</dt>
                <dd className="text-ink font-mono tabular-nums mt-0.5">{selectedPin.voltageKeyOn}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Typical 22→16 Adapter Cable</dt>
                <dd className="text-ink font-medium mt-0.5">{selectedPin.cheapAdapterStatus}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">1999 HZJ105 Field Notes</dt>
                <dd className="text-ink-secondary leading-relaxed mt-1 text-[13px]">{selectedPin.hzj105Note}</dd>
              </div>
            </dl>
          </div>

          <div className="pt-3 border-t border-border-hairline text-xs text-ink-muted">
            Multimeter check: Always measure continuity unplugged first to catch miswired aftermarket 22-pin adapters before powering your Mini VCI.
          </div>
        </aside>
      </div>

      {/* Complete Pin Reference Table */}
      <section className="bg-surface border border-border-hairline rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-border-hairline flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="text-sm font-semibold text-ink">DLC1 Pin-by-Pin Continuity Reference</h3>
          <div className="inline-flex items-center gap-1 p-1 bg-surface-subtle rounded-md shrink-0">
            <button
              type="button"
              onClick={() => setShowOnlyMapped(false)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                !showOnlyMapped ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              All Pins ({DLC1_PINS.length})
            </button>
            <button
              type="button"
              onClick={() => setShowOnlyMapped(true)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                showOnlyMapped ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Key Diagnostic Pins
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-subtle/60 border-b border-border-hairline text-ink-muted font-medium">
                <th className="py-2.5 px-4 whitespace-nowrap">DLC1 Pin</th>
                <th className="py-2.5 px-4 whitespace-nowrap">OBD2 Pin</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Function</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Key ON Voltage</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Adapter Wiring</th>
                <th className="py-2.5 px-4">HZJ105 Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {tablePins.map((pin) => {
                const active = pin.id === selectedPinId;
                return (
                  <tr
                    key={pin.id}
                    onClick={() => setSelectedPinId(pin.id)}
                    className={`cursor-pointer transition-colors ${
                      active ? 'bg-accent-subtle/60' : 'hover:bg-surface-subtle/50'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold text-accent whitespace-nowrap">{pin.label}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-ink whitespace-nowrap">
                      {pin.obd2Pin ? `Pin ${pin.obd2Pin}` : '—'}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-ink whitespace-nowrap">{pin.functionName}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-ink-secondary whitespace-nowrap">{pin.voltageKeyOn}</td>
                    <td className="py-2.5 px-4 text-ink-secondary whitespace-nowrap">{pin.cheapAdapterStatus}</td>
                    <td className="py-2.5 px-4 text-ink-secondary max-w-md">{pin.hzj105Note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
