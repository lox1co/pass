import { loadTenant } from "@/presentation/http/pages";
import { ShopFrame } from "@/presentation/ui/shared/ShopFrame";

export default async function PrivacyPage({ params }: { params: Promise<{ slug: string }> }) {
  const tenant = await loadTenant((await params).slug);
  const { name, privacyContact, customerSessionDays } = tenant.settings.props;
  return (
    <ShopFrame tenant={tenant}>
      <article className="panel prose">
        <h1>Aviso de privacidad</h1>
        <p>{name} es responsable de los datos que entregas al crear tu tarjeta de sellos.</p>
        <h2>Qué datos usamos</h2>
        <p>Tu nombre, tu teléfono, la fecha en que aceptaste este aviso, tus sellos y canjes, y quién te invitó.</p>
        <h2>Para qué</h2>
        <p>Para identificarte en caja, llevar la cuenta de tus sellos, entregar premios y medir el uso del programa.</p>
        <h2>Quién los ve</h2>
        <p>
          El equipo de {name} y los proveedores que alojan este servicio, que pueden estar fuera de tu país. Otros
          negocios de la plataforma no tienen acceso.
        </p>
        <h2>Cuánto tiempo</h2>
        <p>
          Mientras tu tarjeta exista. Una cookie necesaria mantiene tu tarjeta abierta en este dispositivo hasta{" "}
          {customerSessionDays} días sin uso.
        </p>
        <h2>Tus derechos</h2>
        <p>Puedes pedir acceso, corrección, cancelación u oposición escribiendo a: {privacyContact}</p>
      </article>
    </ShopFrame>
  );
}
