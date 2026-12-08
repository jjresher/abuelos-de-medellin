import Experiencia from "@/components/Experiencia";
import { cargarDatos } from "@/lib/datos";

export default function Pagina() {
  return <Experiencia {...cargarDatos()} />;
}
