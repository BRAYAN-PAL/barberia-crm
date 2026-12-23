export default function SetupNeeded() {
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="card max-w-lg">
        <h1 className="font-headline-md text-headline-md text-primary">Falta conectar Supabase</h1>
        <p className="mt-3 text-body-lg text-on-surface-variant">
          Crea un archivo <code className="text-primary">.env</code> dentro de la carpeta <code className="text-primary">web</code>, agrega la URL y la clave pública (anon) de tu proyecto de
          Supabase y reinicia con <code className="text-primary">npm run dev</code>.
        </p>
      </div>
    </div>
  );
}
