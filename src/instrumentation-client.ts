import { z } from "zod";

// Evita que Zod intente compilar funciones en el navegador bajo la CSP de producción.
z.config({ jitless: true });
