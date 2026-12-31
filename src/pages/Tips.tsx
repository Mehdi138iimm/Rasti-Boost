import { Lightbulb, Cpu, MonitorPlay } from "lucide-react";
import { useI18n } from "../i18n";
import { useAppStore } from "../store/useAppStore";
import { Badge, Card } from "../components/ui";

const TIPS = ["driver", "upscaling", "resolution", "power", "background", "osd", "bench"];

export default function Tips() {
  const { t } = useI18n();
  const snapshot = useAppStore((s) => s.snapshot);
  const meta = useAppStore((s) => s.meta);

  const gpu = snapshot?.gpu ?? null;
  const ramGb = snapshot ? snapshot.memory.total_bytes / 1024 ** 3 : null;
  const vramGb = gpu?.memory_total_bytes ? gpu.memory_total_bytes / 1024 ** 3 : null;
  const gpuName = gpu?.name || meta?.cpu_name || null;

  const advice: string[] = [];
  if (ramGb != null && ramGb > 0 && ramGb < 16) {
    advice.push(t("tips.advice.lowRam", { ram: ramGb.toFixed(0) }));
  }
  if (vramGb != null && vramGb > 0) {
    advice.push(t("tips.advice.vram", { vram: vramGb.toFixed(0) }));
  }
  if (gpuName) {
    advice.push(t("tips.advice.gpu", { gpu: gpuName }));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="glass rounded-2xl px-4 py-3 flex items-start gap-2.5">
        <Lightbulb className="w-4 h-4 text-neon-400 mt-0.5 shrink-0" />
        <p className="text-[11.5px] text-slate-400 leading-5">{t("tips.subtitle")}</p>
      </div>

      <Card title={t("tips.hardware")} icon={<Cpu className="w-4 h-4" />}>
        <div className="flex flex-wrap gap-2">
          {meta?.cpu_name && <Badge tone="neutral"><span className="ltr">{meta.cpu_name}</span></Badge>}
          {gpu?.name && <Badge tone="violet"><span className="ltr">{gpu.name}</span></Badge>}
          {ramGb != null && <Badge tone="accent"><span className="ltr">{ramGb.toFixed(0)} GB RAM</span></Badge>}
          {vramGb != null && <Badge tone="good"><span className="ltr">{vramGb.toFixed(0)} GB VRAM</span></Badge>}
          {meta?.gpu_driver_version && (
            <Badge tone="neutral">
              {t("settings.driver")}: <span className="ltr">{meta.gpu_driver_version}</span>
            </Badge>
          )}
        </div>
        {advice.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            {advice.map((a) => (
              <div key={a} className="rounded-xl border border-neon-400/25 bg-neon-400/8 px-3.5 py-2.5 text-[12px] text-slate-200 leading-5">
                {a}
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
        {TIPS.map((id) => (
          <div key={id} className="glass rounded-2xl p-4 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-neon-400/12 border border-neon-400/25 flex items-center justify-center shrink-0">
                <MonitorPlay className="w-4 h-4 text-neon-400" />
              </span>
              <h3 className="text-[13px] font-bold text-slate-50 leading-5">{t(`tips.tip.${id}.title`)}</h3>
            </div>
            <p className="text-[12px] text-slate-400 leading-5">{t(`tips.tip.${id}.body`)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
