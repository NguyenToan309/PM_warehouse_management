import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import { QRCodeSVG } from "qrcode.react";
import { Printer, Radio, Snowflake, AlertTriangle, ArrowUp, Droplets, Sun, X } from "lucide-react";
import type { Product } from "../types/wms";

interface BarcodeLabelModalProps {
  product: Product | null;
  sampleLotCode?: string;
  sampleRfidEpc?: string;
  onClose: () => void;
}

const SYMBOL_LABELS: Record<string, { label: string; icon: JSX.Element }> = {
  cold_chain: { label: "Bảo quản lạnh 2–6°C", icon: <Snowflake className="h-4 w-4 text-sky-600" /> },
  fragile: { label: "Hàng dễ vỡ", icon: <AlertTriangle className="h-4 w-4 text-amber-600" /> },
  this_way_up: { label: "Hướng lên trên", icon: <ArrowUp className="h-4 w-4 text-slate-700" /> },
  keep_dry: { label: "Tránh ẩm ướt", icon: <Droplets className="h-4 w-4 text-blue-600" /> },
  no_sunlight: { label: "Tránh ánh nắng", icon: <Sun className="h-4 w-4 text-orange-600" /> },
};

export function BarcodeLabelModal({
  product,
  sampleLotCode,
  sampleRfidEpc,
  onClose,
}: BarcodeLabelModalProps) {
  const ean13SvgRef = useRef<SVGSVGElement | null>(null);
  const skuSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!product) return;
    if (ean13SvgRef.current) {
      try {
        JsBarcode(ean13SvgRef.current, product.ean13, {
          format: "EAN13",
          width: 2,
          height: 54,
          displayValue: true,
          fontSize: 13,
          margin: 4,
        });
      } catch {
        JsBarcode(ean13SvgRef.current, product.ean13, {
          format: "CODE128",
          width: 1.8,
          height: 54,
          displayValue: true,
        });
      }
    }
    if (skuSvgRef.current) {
      JsBarcode(skuSvgRef.current, product.sku, {
        format: "CODE128",
        width: 1.7,
        height: 46,
        displayValue: true,
        fontSize: 12,
        margin: 4,
      });
    }
  }, [product]);

  if (!product) return null;

  const rfidDisplay = sampleRfidEpc || `E280116060000204${product.id.toString(16).padStart(8, "0").toUpperCase()}`;
  const qrPayload = JSON.stringify({
    sku: product.sku,
    ean13: product.ean13,
    lot_code: sampleLotCode || undefined,
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="print-only-area w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Tem nhãn SKU / Barcode / RFID Test Camera</h3>
            <p className="text-xs text-slate-500">
              Dùng điện thoại hoặc webcam quét trực tiếp mã QR / Barcode này trong các bước Nhập - Kiểm - Xuất
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3c66]"
            >
              <Printer className="h-4 w-4" />
              In tem / PDF
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-6">
          <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="inline-flex items-center gap-2">
                  <span className="rounded bg-[#0F4C81] px-2 py-0.5 text-xs font-bold text-white">VINAMILK WMS</span>
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-semibold ${
                      product.storage_zone_type === "CL"
                        ? "bg-sky-100 text-sky-800"
                        : "bg-indigo-100 text-indigo-800"
                    }`}
                  >
                    {product.storage_zone_type === "CL" ? "KHO MÁT 2–6°C" : "KHO THƯỜNG 18–25°C"}
                  </span>
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                    Nhóm {product.abc_class}
                  </span>
                </div>
                <h4 className="mt-2 text-lg font-bold text-slate-900">{product.name}</h4>
                <p className="text-sm font-mono font-semibold text-[#0F4C81]">SKU: {product.sku}</p>
                <p className="mt-1 text-xs text-slate-600">
                  Quy cách: {product.units_per_pallet} {product.unit}/pallet • Trọng lượng pallet: {product.pallet_gross_weight_kg} kg
                </p>
              </div>
              <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2.5">
                <QRCodeSVG value={qrPayload} size={108} level="M" />
                <span className="mt-1 text-[10px] font-medium text-slate-500">QR Camera Scan</span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col items-center rounded-lg border border-slate-200 bg-white p-3">
                <span className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Mã vạch bán lẻ GS1 EAN-13
                </span>
                <svg ref={ean13SvgRef} />
                <span className="mt-1 text-[11px] font-mono text-slate-500">Thùng EAN-14: {product.ean14}</span>
              </div>
              <div className="flex flex-col items-center rounded-lg border border-slate-200 bg-white p-3">
                <span className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Mã nội bộ Code 128
                </span>
                <svg ref={skuSvgRef} />
                <div className="mt-2 flex items-center gap-1.5 rounded bg-emerald-50 px-2.5 py-1 text-xs font-mono text-emerald-800">
                  <Radio className="h-3.5 w-3.5 text-emerald-600" />
                  <span>RFID: {rfidDisplay}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
              <span className="text-xs font-semibold text-slate-600">Ký mã hiệu bảo quản:</span>
              {product.handling_symbols.map((sym) => {
                const info = SYMBOL_LABELS[sym];
                if (!info) return null;
                return (
                  <span
                    key={sym}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {info.icon}
                    {info.label}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
