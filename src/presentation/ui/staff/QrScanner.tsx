"use client";

import { useEffect, useRef, useState } from "react";
import { decodeQr } from "./decodeQr";

interface Props {
  readonly onRead: (payload: string) => void;
  readonly onCancel: () => void;
}

const SCAN_EVERY_MS = 150;

const cameraProblem = (error: unknown): string => {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "Permite el uso de la cámara en el navegador, o busca por teléfono.";
  if (name === "NotFoundError") return "Este dispositivo no tiene cámara. Busca por teléfono.";
  return "No se pudo abrir la cámara. Busca por teléfono.";
};

export const QrScanner = ({ onRead, onCancel }: Props) => {
  const video = useRef<HTMLVideoElement>(null);
  const deliver = useRef(onRead);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    deliver.current = onRead;
  }, [onRead]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    const canvas = document.createElement("canvas");

    const stop = () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };

    const scan = () => {
      const element = video.current;
      if (stopped || !element || element.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      const payload = decodeQr(element, element.videoWidth, element.videoHeight, canvas);
      if (!payload) return;
      stop();
      deliver.current(payload);
    };

    const start = async () => {
      if (!navigator.mediaDevices) {
        setProblem("La cámara requiere abrir esta página con HTTPS. Busca por teléfono.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped || !video.current) return stop();
        video.current.srcObject = stream;
        await video.current.play();
        timer = setInterval(scan, SCAN_EVERY_MS);
      } catch (error) {
        if (!stopped) setProblem(cameraProblem(error));
      }
    };

    void start();
    return stop;
  }, []);

  return (
    <div className="scanner stack">
      {problem ? (
        <p className="notice bad" role="alert">
          {problem}
        </p>
      ) : (
        <video ref={video} muted playsInline aria-label="Vista de la cámara" />
      )}
      <button onClick={onCancel}>Cerrar cámara</button>
    </div>
  );
};
