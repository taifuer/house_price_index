import { useRef } from "react";
import { Info, X } from "lucide-react";
import { formatPeriod } from "../lib/format";
import type { DatasetDescriptor, Manifest } from "../types";

export function DataNotes({ manifest, dataset }: { manifest: Manifest; dataset: DatasetDescriptor }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { coverage } = dataset;
  return <>
    <button type="button" className="data-notes-link" aria-label="数据说明" title="数据说明"
      aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <Info size={16} aria-hidden="true" />
    </button>
    <dialog ref={dialog} className="data-notes" aria-labelledby="data-notes-title"
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="data-notes-body">
        <div className="data-notes-heading">
          <h2 id="data-notes-title">数据说明</h2>
          <button type="button" className="icon-button" aria-label="关闭数据说明" title="关闭" onClick={() => dialog.current?.close()}>
            <X size={18} />
          </button>
        </div>
        <h3>数据范围</h3>
        <p>{manifest.cities.length} 城，{formatPeriod(manifest.periodRange[0])}至{formatPeriod(manifest.periodRange[1])}，共 {manifest.recordCount.toLocaleString("zh-CN")} 条有效观测。</p>
        <p>当前数据集：{formatPeriod(coverage.firstPeriod)}至{formatPeriod(coverage.lastPeriod)}，
          {coverage.completeMonths}/{coverage.publishedMonths} 个已发布月份数据完整。</p>
        {(coverage.partialMonths > 0 || coverage.unpublishedMonths > 0) &&
          <p>{coverage.partialMonths} 个月数据不完整，{coverage.unpublishedMonths} 个月无发布数据。</p>}
        <h3>指标说明</h3>
        <p>环比：上月 = 100<br />同比：上年同月 = 100<br />累计平均同比：上年同期 = 100</p>
        <p>图中涨跌幅 = 指数 - 100，单位为 %。页面均值为覆盖城市等权描述，不是全国房价指数。</p>
      </div>
    </dialog>
  </>;
}
