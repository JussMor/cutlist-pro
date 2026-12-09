"use client";

import type { StudioPanel } from "@/lib/studio/despiece";

const fmt = (v: number) => v.toFixed(1);
const TH = "py-2 px-3 font-medium";
const TD = "py-2 px-3 text-[#a8a39d]";

export function PanelCutlistTable({ panels }: { panels: StudioPanel[] }) {
  return (
    <table className="w-full border-collapse text-xs">
      <thead>
        <tr className="text-left text-[#8f8a85]">
          <th className={TH}>Role</th>
          <th className={TH}>Orientation</th>
          <th className={TH}>Width (cm)</th>
          <th className={TH}>Height (cm)</th>
          <th className={TH}>Thickness (cm)</th>
          <th className={TH}>Qty</th>
        </tr>
      </thead>
      <tbody>
        {panels.map((p) => (
          <tr key={p.key} className="border-t border-[#2b2928]">
            <td className="px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#f2efea] text-[10px] font-bold text-[#161514]">
                  {p.badge}
                </span>
                <span className="text-[#e7e4df]">{p.role}</span>
              </div>
            </td>
            <td className={TD}>{p.orientation}</td>
            <td className={TD}>{fmt(p.width)}</td>
            <td className={TD}>{fmt(p.height)}</td>
            <td className={TD}>{fmt(p.thickness)}</td>
            <td className="px-3 py-2 font-semibold text-[#e7e4df]">{p.qty}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
