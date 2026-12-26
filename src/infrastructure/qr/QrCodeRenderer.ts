import QRCode from "qrcode";
import type { QrRenderer } from "@/application/ports/services";

export class QrCodeRenderer implements QrRenderer {
  toSvg(payload: string): Promise<string> {
    return QRCode.toString(payload, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
  }
}
