import type { Messages } from './index';

/** Spanish. Keyed by the English text; see scripts/check-i18n.mjs. */
export const es: Messages = {
  'Diagrams — Freagram': 'Diagramas — Freagram',
  'Favourites — Freagram': 'Favoritos — Freagram',
  'Shared with me — Freagram': 'Compartidos conmigo — Freagram',
  'Trash — Freagram': 'Papelera — Freagram',
  'Folder — Freagram': 'Carpeta — Freagram',
  'Sign in — Freagram': 'Iniciar sesión — Freagram',
  'Forgot your password? — Freagram': '¿Olvidaste tu contraseña? — Freagram',
  'Choose a new password — Freagram': 'Elige una contraseña nueva — Freagram',
  'Creating your account — Freagram': 'Creando tu cuenta — Freagram',
  'Confirm your email address — Freagram':
    'Confirma tu correo electrónico — Freagram',
  'Create an account — Freagram': 'Crear una cuenta — Freagram',
  'Diagram — Freagram': 'Diagrama — Freagram',
  'Shared diagram — Freagram': 'Diagrama compartido — Freagram',
  'Freagram — diagrams you write, draw and share with your agents':
    'Freagram — diagramas que escribes, dibujas y compartes con tus agentes',
  'Connect an AI agent — Freagram': 'Conectar un agente de IA — Freagram',
  'Profile — Freagram': 'Perfil — Freagram',
  'Appearance — Freagram': 'Apariencia — Freagram',
  'Password — Freagram': 'Contraseña — Freagram',
  'Connected accounts — Freagram': 'Cuentas conectadas — Freagram',
  'API keys — Freagram': 'Claves de API — Freagram',
  'AI assistant — Freagram': 'Asistente de IA — Freagram',
  'Delete account — Freagram': 'Eliminar cuenta — Freagram',
  'Page not found — Freagram': 'Página no encontrada — Freagram',
  'Go to': 'Ir a',
  Appearance: 'Apariencia',
  Account: 'Cuenta',
  'Sign out': 'Cerrar sesión',
  'Claude Sonnet 5.5': 'Claude Sonnet 5.5',
  'Balanced. A good default for diagrams.':
    'Equilibrado. Una buena opción por defecto para diagramas.',
  'Claude Opus 5.5': 'Claude Opus 5.5',
  'For large or intricate diagrams.': 'Para diagramas grandes o complejos.',
  'Claude Haiku 5.5': 'Claude Haiku 5.5',
  'The fastest and cheapest.': 'El más rápido y el más barato.',
  'Claude Fable 5.2': 'Claude Fable 5.2',
  'The most capable, and the most expensive.': 'El más capaz, y el más caro.',
  'Open weights, answered very fast.': 'Pesos abiertos, responde muy rápido.',
  'OpenRouter picks a model for each request.':
    'OpenRouter elige un modelo para cada petición.',
  'Paste your API key.': 'Pega tu clave de API.',
  'An API key has no spaces or line breaks in it.':
    'Una clave de API no tiene espacios ni saltos de línea.',
  'That does not look like an API key.': 'Eso no parece una clave de API.',
  'Anthropic did not accept this API key. Check that it is complete and still active.':
    'Anthropic no aceptó esta clave de API. Comprueba que está completa y sigue activa.',
  'Anthropic reports a billing problem for this key. Check the plan and the credit of its account.':
    'Anthropic indica un problema de facturación con esta clave. Revisa el plan y el crédito de su cuenta.',
  'This diagram is too large to send to the assistant.':
    'Este diagrama es demasiado grande para enviarlo al asistente.',
  'Anthropic is turning requests for this key away for now (a rate or spending limit). Try again later.':
    'Anthropic está rechazando por ahora las peticiones de esta clave (un límite de frecuencia o de gasto). Inténtalo más tarde.',
  'Anthropic is having trouble at the moment. Try again shortly.':
    'Anthropic tiene problemas en este momento. Inténtalo de nuevo en breve.',
  'Anthropic took too long to answer. Try again.':
    'Anthropic tardó demasiado en responder. Inténtalo de nuevo.',
  'Could not reach Anthropic. Check your connection; a browser extension or a company network may be blocking api.anthropic.com.':
    'No se pudo conectar con Anthropic. Revisa tu conexión; puede que una extensión del navegador o la red de tu empresa bloqueen api.anthropic.com.',
  'The assistant failed unexpectedly. Try again.':
    'El asistente falló de forma inesperada. Inténtalo de nuevo.',
  'This diagram is too large for the model to work on.':
    'Este diagrama es demasiado grande para que el modelo trabaje con él.',
  'The answer was cut off: this diagram is too long for the assistant to write out in one go.':
    'La respuesta se cortó: este diagrama es demasiado largo para que el asistente lo escriba de una vez.',
  'The assistant could not be loaded. Check your connection and try again.':
    'No se pudo cargar el asistente. Revisa tu conexión e inténtalo de nuevo.',
  'Could not reach {provider}. Check your connection; a browser extension or a company network may be blocking it.':
    'No se pudo conectar con {provider}. Revisa tu conexión; puede que una extensión del navegador o la red de tu empresa lo bloqueen.',
  '{provider} did not accept this API key. Check that it is complete and still active.':
    '{provider} no aceptó esta clave de API. Comprueba que está completa y sigue activa.',
  '{provider} reports a billing problem for this key. Check the plan and the credit of its account.':
    '{provider} indica un problema de facturación con esta clave. Revisa el plan y el crédito de su cuenta.',
  '{provider} does not allow this with your key. {detail}':
    '{provider} no permite esto con tu clave. {detail}',
  'The model “{model}” is not available from {provider} for this key. Choose another model.':
    'El modelo “{model}” no está disponible en {provider} para esta clave. Elige otro modelo.',
  '{provider} is turning requests for this key away for now (a rate or spending limit). Try again later.':
    '{provider} está rechazando por ahora las peticiones de esta clave (un límite de frecuencia o de gasto). Inténtalo más tarde.',
  '{provider} is having trouble at the moment. Try again shortly.':
    '{provider} tiene problemas en este momento. Inténtalo de nuevo en breve.',
  '{provider} could not take this request. {detail}':
    '{provider} no pudo atender esta petición. {detail}',
  '{provider} declined this request.': '{provider} rechazó esta petición.',
  '{provider} gave no answer. Try again.':
    '{provider} no dio ninguna respuesta. Inténtalo de nuevo.',
  'Something went wrong. Please try again.':
    'Algo salió mal. Inténtalo de nuevo.',
  'Cannot reach Freagram. Check your connection and try again.':
    'No se puede conectar con Freagram. Revisa tu conexión e inténtalo de nuevo.',
  'Too many requests. Wait a moment and try again.':
    'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
  Language: 'Idioma',
  'Command palette': 'Paleta de comandos',
  'Type a command…': 'Escribe un comando…',
  'Sheet {n}': 'Hoja {n}',
  'No command matches “{query}”.': 'Ningún comando coincide con “{query}”.',
  'Type {*} to confirm': 'Escribe {*} para confirmar',
  Cancel: 'Cancelar',
  'just now': 'ahora mismo',
  'Dismiss notification': 'Cerrar aviso',
  'Connect an AI agent': 'Conectar un agente de IA',
  'Model Context Protocol': 'Model Context Protocol',
  'The server': 'El servidor',
  'Copy the server address': 'Copiar la dirección del servidor',
  Copied: 'Copiado',
  Copy: 'Copiar',
  'A key for the agent': 'Una clave para el agente',
  'The agent acts as you, limited to what its key allows. Give each agent its own key, so you can revoke one without disturbing the others.':
    'El agente actúa en tu nombre, limitado a lo que permite su clave. Da a cada agente su propia clave para poder revocar una sin afectar a las demás.',
  '“{name}” is filled in below': '“{name}” está rellenada abajo',
  'Copy what you need now. Freagram does not store the key and cannot show it again once you leave this page.':
    'Copia ahora lo que necesites. Freagram no guarda la clave y no puede volver a mostrarla cuando salgas de esta página.',
  'Copy the key': 'Copiar la clave',
  'Take the key off this page': 'Quitar la clave de esta página',
  Name: 'Nombre',
  'The agent may': 'El agente puede',
  'Read and change diagrams': 'Leer y cambiar diagramas',
  'Only read diagrams': 'Solo leer diagramas',
  'Create key': 'Crear clave',
  'Already have a key? Put it where the snippets below say {*}.':
    '¿Ya tienes una clave? Ponla donde los fragmentos de abajo dicen {*}.',
  'Manage your keys': 'Gestionar tus claves',
  'Add Freagram to your agent': 'Añade Freagram a tu agente',
  Agent: 'Agente',
  Terminal: 'Terminal',
  'Copy the setup for {client}': 'Copiar la configuración de {client}',
  'Replace {*} with a key — or create one in step 2 and it is filled in for you.':
    'Sustituye {*} por una clave, o crea una en el paso 2 y se rellenará sola.',
  'Try it': 'Pruébalo',
  'Ask your agent something like:': 'Pide a tu agente algo como:',
  "What the agent creates and changes appears among your diagrams, and each change is in the diagram's history under the name of its key.":
    'Lo que el agente crea y cambia aparece entre tus diagramas, y cada cambio queda en el historial del diagrama con el nombre de su clave.',
  'What the agent can do': 'Lo que puede hacer el agente',
  Read: 'Leer',
  Change: 'Cambiar',
  'Diagrams are also available as MCP resources ({*}), for clients that attach resources to a conversation. The same things are possible without MCP through the REST API.':
    'Los diagramas también están disponibles como recursos MCP ({*}), para clientes que adjuntan recursos a una conversación. Sin MCP se puede hacer lo mismo a través de la API REST.',
  'Open-source licenses': 'Licencias de código abierto',
  'Freagram is built on open-source software, including Mermaid.':
    'Freagram está hecho con software de código abierto, como Mermaid.',
  'Privacy policy — Freagram': 'Política de privacidad — Freagram',
  'Privacy policy': 'Política de privacidad',
  'I have read and agree to the {*}.': 'He leído y acepto la {*}.',
  'privacy policy': 'política de privacidad',
  'Tick the privacy policy box above to continue with these, too.':
    'Para continuar con Google o GitHub, marca también la casilla de la política de privacidad de arriba.',
  'You are new to Freagram: tick the privacy policy box, then continue with Google or GitHub again.':
    'Eres nuevo en Freagram: marca la casilla de la política de privacidad y vuelve a continuar con Google o GitHub.',
  'In effect from {date}': 'En vigor desde el {date}',
  'What Freagram keeps about you, why, and what you can do about it, in plain words.':
    'Qué guarda Freagram sobre ti, para qué y qué puedes hacer al respecto, en palabras sencillas.',
  'Questions or requests about your data:':
    'Preguntas o solicitudes sobre tus datos:',
  'Who runs Freagram': 'Quién gestiona Freagram',
  'Freagram is run by Kenzie Tandera, an individual developer in Japan. For anything about your data, write to {email}.':
    'Freagram lo gestiona Kenzie Tandera, un desarrollador independiente en Japón. Para cualquier cosa sobre tus datos, escribe a {email}.',
  'What we keep': 'Qué guardamos',
  'Your account': 'Tu cuenta',
  'Your name and email address. If you sign up with a password, also your username and a scrambled (hashed) form of the password: we never keep the password itself.':
    'Tu nombre y tu dirección de correo. Si te registras con contraseña, también tu nombre de usuario y una forma cifrada (hash) de la contraseña: nunca guardamos la contraseña en sí.',
  'Google and GitHub': 'Google y GitHub',
  'If you sign in with them: your account id there, the email address and name they share, and the address of your profile picture.':
    'Si inicias sesión con ellos: tu identificador de cuenta allí, el correo y el nombre que comparten, y la dirección de tu foto de perfil.',
  'Your diagrams and folders, their version history, and who you share them with, including the email addresses you invite.':
    'Tus diagramas y carpetas, su historial de versiones y con quién los compartes, incluidas las direcciones de correo a las que invitas.',
  'Signing in': 'Inicio de sesión',
  'Your sessions and the API keys you create. Only scrambled forms of their secrets are stored.':
    'Tus sesiones y las claves de API que creas. De sus secretos solo se guarda una forma cifrada.',
  'While you are in a shared diagram, the people in it see your name, your cursor and what you select. This is passed on live and not stored.':
    'Mientras estás en un diagrama compartido, las personas que están en él ven tu nombre, tu cursor y lo que seleccionas. Esto se transmite en directo y no se guarda.',
  'Server logs': 'Registros del servidor',
  'Each request is logged with its time, the page asked for and the type of browser, and the logs are deleted after 14 days. Your IP address is used for a short time to stop repeated sign-in attempts; it is not written to the logs.':
    'Cada solicitud se registra con su hora, la página pedida y el tipo de navegador, y los registros se borran a los 14 días. Tu dirección IP se usa durante poco tiempo para frenar intentos repetidos de inicio de sesión; no se escribe en los registros.',
  'What stays in your browser': 'Lo que se queda en tu navegador',
  'Your theme, language and keyboard shortcuts, and the keys you enter for the AI assistant, are kept in your browser, not on our servers.':
    'Tu tema, idioma y atajos de teclado, y las claves que introduces para el asistente de IA, se guardan en tu navegador, no en nuestros servidores.',
  'When you use the AI assistant, your browser sends your request and the diagram straight to the AI provider you chose (such as Anthropic, OpenAI or Google). It never passes through Freagram, and that provider’s own privacy policy applies.':
    'Cuando usas el asistente de IA, tu navegador envía tu petición y el diagrama directamente al proveedor de IA que elegiste (como Anthropic, OpenAI o Google). Nunca pasa por Freagram, y se aplica la política de privacidad de ese proveedor.',
  'Why we use it': 'Para qué lo usamos',
  'To run Freagram: to sign you in, save and show your diagrams, let you share them and work on them together, and send the emails you need (confirming your address, resetting your password, invitations).':
    'Para que Freagram funcione: iniciar tu sesión, guardar y mostrar tus diagramas, permitirte compartirlos y trabajar en ellos con otros, y enviarte los correos necesarios (confirmar tu dirección, restablecer la contraseña, invitaciones).',
  'To keep Freagram and the people using it safe from abuse and attacks.':
    'Para proteger Freagram y a quienes lo usan frente a abusos y ataques.',
  'We do not sell your data, show ads, or track you. The only analytics are the visit counts from Cloudflare described below, which use no cookies.':
    'No vendemos tus datos, no mostramos anuncios ni te rastreamos. La única analítica es el recuento de visitas de Cloudflare descrito más abajo, que no usa cookies.',
  'Who else handles it': 'Quién más los trata',
  'Carries and protects all traffic to Freagram. It tells us which country a visit comes from; we use that only to choose the language Freagram starts in. It also counts visits and how fast pages load for us (Cloudflare Web Analytics), without cookies and without telling us who you are.':
    'Transporta y protege todo el tráfico hacia Freagram. Nos dice de qué país viene una visita; solo lo usamos para elegir el idioma en el que empieza Freagram. También cuenta las visitas y la velocidad de carga de las páginas (Cloudflare Web Analytics), sin cookies y sin decirnos quién eres.',
  'Sends our emails, so it receives your email address and what the email says.':
    'Envía nuestros correos, así que recibe tu dirección de correo y el contenido del mensaje.',
  'Only when you choose to sign in with them.':
    'Solo si eliges iniciar sesión con ellos.',
  'Cloudflare and Resend are companies in the United States, so what they handle may be processed outside Japan. Apart from them, we share your data only when the law requires it.':
    'Cloudflare y Resend son empresas de Estados Unidos, así que lo que tratan puede procesarse fuera de Japón. Aparte de ellos, solo compartimos tus datos cuando la ley lo exige.',
  'How long we keep it': 'Cuánto tiempo los guardamos',
  'As long as you have an account. Deleting your account (Settings → Delete account) removes it and the diagrams you own straight away.':
    'Mientras tengas una cuenta. Al eliminar tu cuenta (Ajustes → Eliminar cuenta) se borran de inmediato la cuenta y los diagramas que te pertenecen.',
  'A sign-up that is never confirmed is removed when its link expires.':
    'Un registro que nunca se confirma se elimina cuando caduca su enlace.',
  'Your choices': 'Tus opciones',
  'In Settings you can change your name, connect or disconnect Google and GitHub, and delete your account at any time.':
    'En Ajustes puedes cambiar tu nombre, conectar o desconectar Google y GitHub, y eliminar tu cuenta cuando quieras.',
  'You can also ask us what we keep about you, to correct it, to stop using it, or to delete it. Write to {email} and we will answer as soon as we can.':
    'También puedes pedirnos qué guardamos sobre ti, que lo corrijamos, que dejemos de usarlo o que lo eliminemos. Escribe a {email} y te responderemos lo antes posible.',
  'Keeping it safe': 'Cómo lo protegemos',
  'Passwords and secrets are stored only in hashed form, every connection is encrypted (HTTPS), and only the operator can reach the servers. No system is perfectly safe: if something puts your data at risk, we will tell you.':
    'Las contraseñas y los secretos solo se guardan cifrados (hash), todas las conexiones van cifradas (HTTPS) y solo el responsable puede acceder a los servidores. Ningún sistema es totalmente seguro: si algo pone en riesgo tus datos, te avisaremos.',
  'Changes to this policy': 'Cambios en esta política',
  'If this policy changes, the date at the top changes too. For a change that matters, we will tell you in Freagram before it applies.':
    'Si esta política cambia, la fecha de arriba también cambia. Si el cambio es importante, te lo diremos en Freagram antes de que se aplique.',
  'API reference': 'Referencia de la API',
  'Draw a sequence diagram of our login flow in Freagram.':
    'Dibuja en Freagram un diagrama de secuencia de nuestro flujo de inicio de sesión.',
  'Find my checkout diagram in Freagram and add a refund path to it.':
    'Busca mi diagrama de pago en Freagram y añádele un camino de reembolso.',
  'Render the “Architecture” diagram from Freagram and tell me what is missing.':
    'Dibuja el diagrama “Architecture” de Freagram y dime qué falta.',
  'Key created and filled in below': 'Clave creada y rellenada abajo',
  'Could not create the key.': 'No se pudo crear la clave.',
  'Could not copy. Select the text and copy it by hand.':
    'No se pudo copiar. Selecciona el texto y cópialo a mano.',
  'Run this once in a terminal:': 'Ejecuta esto una vez en una terminal:',
  'Then start Claude Code and type /mcp: Freagram should be listed as connected.':
    'Después abre Claude Code y escribe /mcp: Freagram debería aparecer como conectado.',
  'Add Freagram to your MCP servers:': 'Añade Freagram a tus servidores MCP:',
  'Use the file in your home folder rather than a project’s .cursor/mcp.json: a key in a project file is easily committed by accident.':
    'Usa el archivo de tu carpeta personal en lugar del .cursor/mcp.json de un proyecto: una clave en un archivo del proyecto se sube por error con facilidad.',
  'Add Freagram to the workspace’s MCP servers:':
    'Añade Freagram a los servidores MCP del espacio de trabajo:',
  'VS Code asks for the key the first time and keeps it in its secret storage, so the key never ends up in the file.':
    'VS Code pide la clave la primera vez y la guarda en su almacenamiento de secretos, así que la clave nunca acaba en el archivo.',
  'Claude Desktop starts MCP servers as local commands; the mcp-remote bridge (needs Node.js) connects it to Freagram:':
    'Claude Desktop inicia los servidores MCP como comandos locales; el puente mcp-remote (necesita Node.js) lo conecta a Freagram:',
  'Any client that speaks MCP over Streamable HTTP works: give it the server address and an Authorization header. To check the connection by hand:':
    'Sirve cualquier cliente que hable MCP sobre Streamable HTTP: dale la dirección del servidor y una cabecera Authorization. Para comprobar la conexión a mano:',
  'The answer lists the tools the key may use. The server is stateless: there is no session to open first.':
    'La respuesta enumera las herramientas que puede usar la clave. El servidor no guarda estado: no hay que abrir una sesión antes.',
  'Folders and views': 'Carpetas y vistas',
  'Folder path': 'Ruta de la carpeta',
  'All diagrams': 'Todos los diagramas',
  'Search diagrams by title or content':
    'Buscar diagramas por título o contenido',
  'Search title or content': 'Buscar título o contenido',
  'Sort by': 'Ordenar por',
  Layout: 'Disposición',
  'Grid view': 'Vista de cuadrícula',
  'List view': 'Vista de lista',
  'Empty trash': 'Vaciar papelera',
  'Diagrams in the trash can be restored for 30 days. After that they are deleted for good.':
    'Los diagramas de la papelera se pueden restaurar durante 30 días. Después se eliminan para siempre.',
  'Sub-folders': 'Subcarpetas',
  '{count} found': '{count} encontrados',
  'Loading diagrams': 'Cargando diagramas',
  'Try again': 'Reintentar',
  'This folder does not exist': 'Esta carpeta no existe',
  'It may have been deleted. Its diagrams, if any, are in the trash.':
    'Puede que se haya eliminado. Sus diagramas, si los había, están en la papelera.',
  'Back to all diagrams': 'Volver a todos los diagramas',
  'No matches': 'Sin resultados',
  'Nothing here matches “{query}”. Search looks at titles and at the Mermaid source.':
    'Nada coincide con “{query}”. La búsqueda mira los títulos y el código Mermaid.',
  'Clear search': 'Borrar búsqueda',
  'The trash is empty': 'La papelera está vacía',
  'Diagrams you delete stay here for 30 days before they are removed for good.':
    'Los diagramas que eliminas se quedan aquí 30 días antes de borrarse para siempre.',
  'Nothing has been shared with you yet':
    'Todavía no han compartido nada contigo',
  'Diagrams other people invite you to, and shared links you choose to keep, are collected here.':
    'Aquí se reúnen los diagramas a los que te invitan y los enlaces compartidos que decides conservar.',
  'No favourites yet': 'Aún no hay favoritos',
  'Star the diagrams you come back to and they will be collected here.':
    'Marca con una estrella los diagramas a los que vuelves y se reunirán aquí.',
  'This folder is empty': 'Esta carpeta está vacía',
  'Create a diagram here, or drag one onto the folder in the sidebar.':
    'Crea un diagrama aquí o arrastra uno a la carpeta en la barra lateral.',
  'New diagram': 'Nuevo diagrama',
  'Create your first diagram': 'Crea tu primer diagrama',
  'Write Mermaid, watch it render, share it. Start blank or from one of the templates.':
    'Escribe Mermaid, míralo dibujarse y compártelo. Empieza en blanco o desde una plantilla.',
  'Showing {shown} of {total}': 'Mostrando {shown} de {total}',
  'Load more': 'Cargar más',
  Favourites: 'Favoritos',
  'Shared with me': 'Compartidos conmigo',
  Trash: 'Papelera',
  Folder: 'Carpeta',
  '{n} diagram': '{n} diagrama',
  '{n} diagrams': '{n} diagramas',
  'Folder {name}: {count}': 'Carpeta {name}: {count}',
  'Show the parts one by one, full screen':
    'Mostrar las partes una a una, a pantalla completa',
  Present: 'Presentar',
  Presentation: 'Presentación',
  'Previous part': 'Parte anterior',
  'Next part': 'Parte siguiente',
  'End the presentation': 'Terminar la presentación',
  'Make a diagram of each part, in a new folder':
    'Crear un diagrama de cada parte, en una carpeta nueva',
  'Split into a folder': 'Dividir en una carpeta',
  'Make a diagram of each of the {n} parts, in a new folder “{folder}”? They are copies: “{title}” stays as it is.':
    '¿Crear un diagrama de cada una de las {n} partes, en una carpeta nueva «{folder}»? Son copias: «{title}» queda como está.',
  Split: 'Dividir',
  'Could not create the folder.': 'No se pudo crear la carpeta.',
  'Open the folder': 'Abrir la carpeta',
  Embed: 'Insertar',
  'Copy Markdown that shows the diagram as a picture, always its latest version (for a README or docs)':
    'Copiar Markdown que muestra el diagrama como imagen, siempre en su última versión (para un README o documentación)',
  'Markdown copied. The picture shows the latest version, to anyone.':
    'Markdown copiado. La imagen muestra la última versión, a cualquiera.',
  'Since then:': 'Desde entonces:',
  '{n} added': '{n} añadidos',
  '{n} removed': '{n} quitados',
  '{n} changed': '{n} cambiados',
  'Mark on the drawing': 'Marcar en el dibujo',
  'The drawing is the same now.': 'El dibujo es igual ahora.',
  '{n} parts are now diagrams in “{folder}”':
    'Las {n} partes ahora son diagramas en «{folder}»',
  '{failed} of {n} parts could not be made into diagrams':
    '{failed} de {n} partes no se pudieron convertir en diagramas',
  'Last edited': 'Última edición',
  'Newest first': 'Más recientes primero',
  'Oldest first': 'Más antiguos primero',
  'Title A–Z': 'Título A–Z',
  'Title Z–A': 'Título Z–A',
  'Could not load your diagrams.': 'No se pudieron cargar tus diagramas.',
  'Could not load more diagrams.': 'No se pudieron cargar más diagramas.',
  'Could not load your folders.': 'No se pudieron cargar tus carpetas.',
  'Could not create the diagram.': 'No se pudo crear el diagrama.',
  'Rename diagram': 'Renombrar diagrama',
  Title: 'Título',
  Rename: 'Renombrar',
  'Could not update favourites.': 'No se pudieron actualizar los favoritos.',
  'Created “{title}” in your diagrams': 'Se creó “{title}” en tus diagramas',
  'Created “{title}”': 'Se creó “{title}”',
  'Remove “{title}” from your list?': '¿Quitar “{title}” de tu lista?',
  'You will no longer be able to open it. {owner} can share it with you again.':
    'Ya no podrás abrirlo. {owner} puede volver a compartirlo contigo.',
  Remove: 'Quitar',
  '“{title}” removed from your list': 'Se quitó “{title}” de tu lista',
  'Move “{title}”': 'Mover “{title}”',
  'Move here': 'Mover aquí',
  'Moved to {folder}': 'Movido a {folder}',
  'Moved to the top level': 'Movido al nivel superior',
  Undo: 'Deshacer',
  '“{title}” moved to the trash': '“{title}” se movió a la papelera',
  '“{title}” restored': 'Se restauró “{title}”',
  'Delete permanently?': '¿Eliminar para siempre?',
  '“{title}” and its history will be deleted for good. This cannot be undone.':
    '“{title}” y su historial se eliminarán para siempre. No se puede deshacer.',
  'Delete permanently': 'Eliminar para siempre',
  'Empty the trash?': '¿Vaciar la papelera?',
  '{n} diagram will be deleted for good. This cannot be undone.':
    '{n} diagrama se eliminará para siempre. No se puede deshacer.',
  '{n} diagrams will be deleted for good. This cannot be undone.':
    '{n} diagramas se eliminarán para siempre. No se puede deshacer.',
  'Folder name': 'Nombre de la carpeta',
  'Create folder': 'Crear carpeta',
  'Rename folder': 'Renombrar carpeta',
  'Move “{name}”': 'Mover “{name}”',
  'Delete “{name}”?': '¿Eliminar “{name}”?',
  'The folder and its sub-folders will be deleted. The diagrams inside are moved to the trash, where they can be restored for 30 days.':
    'Se eliminarán la carpeta y sus subcarpetas. Los diagramas que contiene pasan a la papelera, donde se pueden restaurar durante 30 días.',
  'Delete folder': 'Eliminar carpeta',
  'deleted {when}': 'eliminado {when}',
  '{n} day left': 'queda {n} día',
  '{n} days left': 'quedan {n} días',
  'edited {when}': 'editado {when}',
  'shared by {name}': 'compartido por {name}',
  'in {folder}': 'en {folder}',
  'Can edit': 'Puede editar',
  'View only': 'Solo lectura',
  'In folder {folder}': 'En la carpeta {folder}',
  'Remove from favourites: {title}': 'Quitar de favoritos: {title}',
  'Add to favourites: {title}': 'Añadir a favoritos: {title}',
  'Actions for {title}': 'Acciones de {title}',
  Restore: 'Restaurar',
  'Delete permanently…': 'Eliminar para siempre…',
  Open: 'Abrir',
  'Make a copy of my own': 'Hacer una copia propia',
  'Remove from my list…': 'Quitar de mi lista…',
  'Rename…': 'Renombrar…',
  Duplicate: 'Duplicar',
  'Move to…': 'Mover a…',
  'Remove from favourites': 'Quitar de favoritos',
  'Add to favourites': 'Añadir a favoritos',
  'Move to trash': 'Mover a la papelera',
  Destination: 'Destino',
  'Top level': 'Nivel superior',
  'Diagram views': 'Vistas de diagramas',
  Folders: 'Carpetas',
  'Hide folders': 'Ocultar carpetas',
  'Show folders': 'Mostrar carpetas',
  'New folder': 'Nueva carpeta',
  'No folders yet. Create one to organise your diagrams.':
    'Aún no hay carpetas. Crea una para organizar tus diagramas.',
  'Actions for folder {name}': 'Acciones de la carpeta {name}',
  'New folder inside…': 'Nueva carpeta dentro…',
  'Delete folder…': 'Eliminar carpeta…',
  'Start blank or from a template — one for every Mermaid diagram type.':
    'Empieza en blanco o desde una plantilla: hay una para cada tipo de diagrama de Mermaid.',
  Close: 'Cerrar',
  'Search templates': 'Buscar plantillas',
  'Blank diagram': 'Diagrama en blanco',
  'A small flowchart to start from.':
    'Un pequeño diagrama de flujo para empezar.',
  'No template matches “{query}”.': 'Ninguna plantilla coincide con “{query}”.',
  'Asking {model}…': 'Consultando a {model}…',
  '{model} is writing…': '{model} está escribiendo…',
  'Checking that the diagram draws…': 'Comprobando que el diagrama se dibuja…',
  'It did not draw. Asking {model} to fix it…':
    'No se dibujó. Pidiendo a {model} que lo corrija…',
  'Diagram assistant': 'Asistente de diagramas',
  '{n} characters': '{n} caracteres',
  Dismiss: 'Cerrar',
  'Open AI settings': 'Abrir ajustes de IA',
  'Fix the error with AI': 'Corregir el error con IA',
  'Describe a diagram or a change': 'Describe un diagrama o un cambio',
  'Describe a diagram or a change…': 'Describe un diagrama o un cambio…',
  'Model: {model}': 'Modelo: {model}',
  'Stop (Esc)': 'Detener (Esc)',
  'Ask (Enter)': 'Preguntar (Enter)',
  "Your request and this diagram's code go straight to {provider}, with your key. Enter sends; Shift + Enter starts a new line.":
    'Tu petición y el código de este diagrama van directamente a {provider}, con tu clave. Enter envía; Mayús + Enter crea una línea nueva.',
  'The assistant uses your own {provider} API key.':
    'El asistente usa tu propia clave de API de {provider}.',
  'Add it in Settings': 'Añádela en Ajustes',
  Model: 'Modelo',
  'AI settings…': 'Ajustes de IA…',
  'Add your {provider} API key in Settings to use the assistant.':
    'Añade tu clave de API de {provider} en Ajustes para usar el asistente.',
  'This diagram is too large for the assistant: it writes the whole diagram out again, and this one would not fit in an answer.':
    'Este diagrama es demasiado grande para el asistente: reescribe el diagrama entero, y este no cabría en una respuesta.',
  'Both are empty.': 'Ambos están vacíos.',
  Added: 'Añadida',
  Removed: 'Eliminada',
  'Show {n} unchanged lines': 'Mostrar {n} líneas sin cambios',
  'Changes to the code: {added} added, {removed} removed':
    'Cambios en el código: {added} añadidas, {removed} eliminadas',
  '{n} line': '{n} línea',
  '{n} lines': '{n} líneas',
  'Review the proposed change': 'Revisar el cambio propuesto',
  'Close without changing the diagram': 'Cerrar sin cambiar el diagrama',
  'The diagram has changed since this was asked for. The comparison below is with the diagram as it is now: accepting replaces those newer changes too.':
    'El diagrama ha cambiado desde que se pidió esto. La comparación de abajo es con el diagrama tal como está ahora: aceptar sustituye también esos cambios más recientes.',
  'Mermaid cannot draw this proposal: {error} You can reject it, or accept it and correct the code yourself.':
    'Mermaid no puede dibujar esta propuesta: {error} Puedes rechazarla, o aceptarla y corregir el código tú mismo.',
  Code: 'Código',
  Preview: 'Vista previa',
  'The diagram as proposed': 'El diagrama propuesto',
  'There is nothing to preview: the proposal does not draw.':
    'No hay nada que previsualizar: la propuesta no se puede dibujar.',
  'Written by {model} with your key: {in} tokens in, {out} out.':
    'Escrito por {model} con tu clave: {in} tokens de entrada, {out} de salida.',
  'This diagram can no longer be edited here, so the proposal cannot be applied.':
    'Este diagrama ya no se puede editar aquí, así que no se puede aplicar la propuesta.',
  Reject: 'Rechazar',
  Accept: 'Aceptar',
  'Press Escape, then Tab to move focus out of the editor.':
    'Pulsa Esc y luego Tab para sacar el foco del editor.',
  'Diagram canvas': 'Lienzo del diagrama',
  'Rendering…': 'Dibujando…',
  'Nothing to show yet. The diagram appears here as soon as the source is valid.':
    'Aún no hay nada que mostrar. El diagrama aparece aquí en cuanto el código es válido.',
  'Drag to pan and scroll to zoom. With the keyboard: arrow keys pan, plus and minus zoom, 0 fits the diagram, 1 shows it at actual size, F toggles full screen.':
    'Arrastra para desplazar y usa la rueda para hacer zoom. Con el teclado: las flechas desplazan, más y menos hacen zoom, 0 ajusta el diagrama, 1 lo muestra a tamaño real y F alterna la pantalla completa.',
  'Canvas view': 'Vista del lienzo',
  'Zoom out': 'Alejar',
  'Zoom {percent}%. Show at actual size':
    'Zoom {percent}%. Mostrar a tamaño real',
  'Zoom in': 'Acercar',
  'Fit to screen': 'Ajustar a la pantalla',
  'Actual size, 1:1': 'Tamaño real, 1:1',
  'Exit full screen': 'Salir de pantalla completa',
  'Full screen': 'Pantalla completa',
  'Back to diagrams shared with you':
    'Volver a los diagramas compartidos contigo',
  'Diagram title': 'Título del diagrama',
  Status: 'Estado',
  'Revision {n} of this diagram': 'Revisión {n} de este diagrama',
  Rev: 'Rev',
  'Owned by {name}': 'Propiedad de {name}',
  'Shared by {name}': 'Compartido por {name}',
  'Diagram appearance': 'Apariencia del diagrama',
  'Diagram theme: {theme}': 'Tema del diagrama: {theme}',
  'Layout engine': 'Motor de disposición',
  'Flow direction': 'Dirección del flujo',
  'Diagram actions': 'Acciones del diagrama',
  'Switch to the light theme': 'Cambiar al tema claro',
  'Switch to the dark theme': 'Cambiar al tema oscuro',
  'Version history': 'Historial de versiones',
  History: 'Historial',
  Share: 'Compartir',
  Export: 'Exportar',
  'Loading diagram…': 'Cargando diagrama…',
  'Diagram not found': 'Diagrama no encontrado',
  'This diagram does not exist, or you do not have access to it.':
    'Este diagrama no existe o no tienes acceso a él.',
  'Back to your diagrams': 'Volver a tus diagramas',
  'Could not load the diagram': 'No se pudo cargar el diagrama',
  'Check your connection and try again.':
    'Revisa tu conexión e inténtalo de nuevo.',
  'This diagram was changed somewhere else — by a collaborator, another tab or an agent — since you opened it. Your edits here have not been saved.':
    'Este diagrama se cambió en otro lugar —por un colaborador, otra pestaña o un agente— desde que lo abriste. Tus cambios aquí no se han guardado.',
  'Load their version': 'Cargar su versión',
  'Overwrite with mine': 'Sobrescribir con la mía',
  'This diagram is in the trash and cannot be edited.':
    'Este diagrama está en la papelera y no se puede editar.',
  'Viewing the version from {when} by {name}. Nothing has been changed yet.':
    'Viendo la versión del {when} de {name}. Todavía no se ha cambiado nada.',
  'Back to current': 'Volver a la actual',
  'Restore this version': 'Restaurar esta versión',
  'Mermaid source': 'Código Mermaid',
  'Hide code panel': 'Ocultar panel de código',
  'Hide code (Ctrl/⌘ + \\)': 'Ocultar código (Ctrl/⌘ + \\)',
  'Line {n}': 'Línea {n}',
  'Hide details': 'Ocultar detalles',
  'Show details': 'Mostrar detalles',
  'Fix with AI': 'Corregir con IA',
  'Resize code panel': 'Cambiar el tamaño del panel de código',
  'Diagram preview': 'Vista previa del diagrama',
  'Show code (Ctrl/⌘ + \\)': 'Mostrar código (Ctrl/⌘ + \\)',
  'Show code': 'Mostrar código',
  'SVG…': 'SVG…',
  'PNG…': 'PNG…',
  'PDF…': 'PDF…',
  'Copy Mermaid code': 'Copiar código Mermaid',
  'ELK: orthogonal routing, tidier for larger graphs':
    'ELK: trazado ortogonal, más ordenado en grafos grandes',
  'Dagre: the classic Mermaid layout':
    'Dagre: la disposición clásica de Mermaid',
  Freagram: 'Freagram',
  Mermaid: 'Mermaid',
  Diagram: 'Diagrama',
  'Save now, as a version of its own': 'Guardar ahora, como versión propia',
  Redo: 'Rehacer',
  View: 'Ver',
  'Fit the diagram to the screen': 'Ajustar el diagrama a la pantalla',
  'Show at actual size': 'Mostrar a tamaño real',
  'Go to the canvas': 'Ir al lienzo',
  'Go to the code': 'Ir al código',
  'Export as SVG': 'Exportar como SVG',
  'Export as PNG': 'Exportar como PNG',
  'Export as PDF': 'Exportar como PDF',
  'Copy the Mermaid code': 'Copiar el código Mermaid',
  'Share…': 'Compartir…',
  'Lay out with ELK': 'Disponer con ELK',
  'Lay out with Dagre': 'Disponer con Dagre',
  'Flow top to bottom': 'Flujo de arriba abajo',
  'Flow left to right': 'Flujo de izquierda a derecha',
  'Flow bottom to top': 'Flujo de abajo arriba',
  'Flow right to left': 'Flujo de derecha a izquierda',
  Assistant: 'Asistente',
  'Ask the assistant…': 'Preguntar al asistente…',
  'Fix the syntax error with AI': 'Corregir el error de sintaxis con IA',
  'Add a participant': 'Añadir un participante',
  'Add a node': 'Añadir un nodo',
  'Mermaid code copied': 'Código Mermaid copiado',
  'Could not copy. Select the code and copy it by hand.':
    'No se pudo copiar. Selecciona el código y cópialo a mano.',
  'Live collaboration is not available right now. Your changes are still saved.':
    'La colaboración en vivo no está disponible ahora. Tus cambios se siguen guardando.',
  'You are offline. Your changes will be saved when you are back online.':
    'Estás sin conexión. Tus cambios se guardarán cuando vuelvas a estar en línea.',
  'Could not save the diagram.': 'No se pudo guardar el diagrama.',
  'Could not load the latest version.': 'No se pudo cargar la última versión.',
  'Could not rename the diagram.': 'No se pudo renombrar el diagrama.',
  'Could not update the diagram.': 'No se pudo actualizar el diagrama.',
  'Diagram restored': 'Diagrama restaurado',
  'Could not restore the diagram.': 'No se pudo restaurar el diagrama.',
  'Export diagram': 'Exportar diagrama',
  Format: 'Formato',
  Resolution: 'Resolución',
  '{width} × {height} pixels': '{width} × {height} píxeles',
  '— the largest size a browser can produce for this diagram':
    '— el tamaño máximo que un navegador puede generar para este diagrama',
  Background: 'Fondo',
  Transparent: 'Transparente',
  Solid: 'Sólido',
  "The page is {size} px and uses the theme's background.":
    'La página mide {size} px y usa el fondo del tema.',
  'Portable text': 'Texto portable',
  'Draw labels as plain SVG text so the file also opens correctly in design and office tools. Line breaks can differ slightly from the canvas.':
    'Dibuja las etiquetas como texto SVG simple para que el archivo también se abra bien en herramientas de diseño y ofimática. Los saltos de línea pueden variar un poco respecto al lienzo.',
  Download: 'Descargar',
  SVG: 'SVG',
  'Vector. Stays sharp at any size.': 'Vectorial. Nítido a cualquier tamaño.',
  PNG: 'PNG',
  'Image. Works everywhere.': 'Imagen. Funciona en todas partes.',
  PDF: 'PDF',
  'One page, the size of the diagram.': 'Una página, del tamaño del diagrama.',
  'Close version history': 'Cerrar historial de versiones',
  'Loading versions': 'Cargando versiones',
  'Could not load the history.': 'No se pudo cargar el historial.',
  Current: 'Actual',
  'Load older versions': 'Cargar versiones anteriores',
  'Could not load older versions.':
    'No se pudieron cargar versiones anteriores.',
  'Could not open that version.': 'No se pudo abrir esa versión.',
  'Version restored': 'Versión restaurada',
  'Could not restore that version.': 'No se pudo restaurar esa versión.',
  'Also in this diagram': 'También en este diagrama',
  Editing: 'Editando',
  Viewing: 'Viendo',
  '{name} is also here': '{name} también está aquí',
  '{a} and {b} are also here': '{a} y {b} también están aquí',
  '{n} other people are here': 'Hay {n} personas más aquí',
  'Connecting…': 'Conectando…',
  'Offline — reconnecting…': 'Sin conexión — reconectando…',
  Saved: 'Guardado',
  'Offline — not saved yet': 'Sin conexión — aún no guardado',
  'Saving…': 'Guardando…',
  'Unsaved changes': 'Cambios sin guardar',
  'Offline — not saved': 'Sin conexión — no guardado',
  'Changed elsewhere': 'Cambiado en otro lugar',
  'Not saved': 'No guardado',
  'The code is being changed right now. Try again in a moment.':
    'El código se está cambiando en este momento. Inténtalo de nuevo en un momento.',
  'Text changed': 'Texto cambiado',
  'Changed to {variant}': 'Cambiado a {variant}',
  'Added a participant': 'Se añadió un participante',
  'Added a node': 'Se añadió un nodo',
  'Added a message': 'Se añadió un mensaje',
  'Added an edge': 'Se añadió una arista',
  Deleted: 'Eliminado',
  'Deleted {n} things': 'Se eliminaron {n} elementos',
  Grouped: 'Agrupado',
  Ungrouped: 'Desagrupado',
  'Drag to connect': 'Arrastra para conectar',
  'Text of {name}': 'Texto de {name}',
  'This diagram uses syntax that can only be edited as code.':
    'Este diagrama usa sintaxis que solo se puede editar como código.',
  'Edit the diagram': 'Editar el diagrama',
  Select: 'Seleccionar',
  'Select something in the diagram': 'Selecciona algo en el diagrama',
  'Edit text': 'Editar texto',
  'Edit text (Enter, or double-click)': 'Editar texto (Enter o doble clic)',
  'Add a connected node': 'Añadir un nodo conectado',
  'Add a node connected from this one': 'Añadir un nodo conectado desde este',
  'Connect to': 'Conectar a',
  Ungroup: 'Desagrupar',
  'Ungroup: keep what is inside': 'Desagrupar: conservar lo que hay dentro',
  Group: 'Agrupar',
  'Put into a group': 'Poner en un grupo',
  Delete: 'Eliminar',
  'Add participant': 'Añadir participante',
  'Add node': 'Añadir nodo',
  Shape: 'Forma',
  'Drawn as': 'Dibujado como',
  'Line style': 'Estilo de línea',
  'Your agent works on the same diagram':
    'Tu agente trabaja en el mismo diagrama',
  'Everything a person can do here, an agent can do through the REST API and the MCP server: list, read, create, change, validate and render diagrams.':
    'Todo lo que una persona puede hacer aquí, un agente lo puede hacer a través de la API REST y el servidor MCP: listar, leer, crear, cambiar, validar y dibujar diagramas.',
  'What an agent changes appears in open editors at once':
    'Lo que cambia un agente aparece al instante en los editores abiertos',
  'An agent never overwrites what somebody typed a moment ago':
    'Un agente nunca sobrescribe lo que alguien acaba de escribir',
  'Each of its changes is a version, signed with the name of its key':
    'Cada cambio suyo es una versión, firmada con el nombre de su clave',
  'Connect Claude Code, once, in a terminal':
    'Conecta Claude Code una vez, en una terminal',
  'Cursor, VS Code and other clients are set up from the app, with a key you create there.':
    'Cursor, VS Code y otros clientes se configuran desde la aplicación, con una clave que creas allí.',
  'Sheet 03 / 04': 'Hoja 03 / 04',
  'Free, and not a trial': 'Gratis, y no es una prueba',
  'No paid tier, no limit on diagrams, lines or collaborators. The only limits are there against abuse: 1 MB per diagram, and rate limits.':
    'Sin plan de pago y sin límite de diagramas, líneas ni colaboradores. Los únicos límites existen contra el abuso: 1 MB por diagrama y límites de solicitudes.',
  'Start a diagram': 'Empezar un diagrama',
  'What Freagram costs, and its limits': 'Lo que cuesta Freagram y sus límites',
  Item: 'Elemento',
  Limit: 'Límite',
  Price: 'Precio',
  Free: 'Gratis',
  Diagrams: 'Diagramas',
  'No limit': 'Sin límite',
  'Lines in a diagram': 'Líneas de un diagrama',
  Collaborators: 'Colaboradores',
  'Size of one diagram': 'Tamaño de un diagrama',
  '1 MB': '1 MB',
  'against abuse': 'contra el abuso',
  Requests: 'Solicitudes',
  'Rate limited': 'Con límite de frecuencia',
  'Sheet 04 / 04': 'Hoja 04 / 04',
  'Freagram, home': 'Freagram, inicio',
  'For agents': 'Para agentes',
  'Sign in': 'Iniciar sesión',
  'Write a diagram, or let your agent draw it':
    'Escribe un diagrama, o deja que tu agente lo dibuje',
  'Freagram turns a few lines of text into a diagram on a live canvas. Change it as code or by pointing at it, together with your team and your AI agents.':
    'Freagram convierte unas líneas de texto en un diagrama sobre un lienzo vivo. Cámbialo como código o señalándolo, junto con tu equipo y tus agentes de IA.',
  'Order flow': 'Flujo de pedido',
  'Drawn by': 'Dibujado por',
  'Grace, Agent': 'Grace, Agente',
  Scale: 'Escala',
  Fit: 'Ajustada',
  Sheet: 'Hoja',
  'Connect an agent': 'Conectar un agente',
  'Spec · order-flow.mmd': 'Especificación · order-flow.mmd',
  'A diagram in Freagram: its code and its drawing':
    'Un diagrama en Freagram: su código y su dibujo',
  'A sample sheet. The red cloud is what the agent changed.':
    'Una hoja de ejemplo. La nube roja es lo que cambió el agente.',
  More: 'Más',
  'Drawing…': 'Dibujando…',
  'Does not draw yet': 'Aún no se dibuja',
  Drawn: 'Dibujado',
  'Grace · layer 2': 'Grace · capa 2',
  'Agent · layer 3': 'Agente · capa 3',
  Reset: 'Restablecer',
  'Type here': 'Escribe aquí',
  'The code of the diagram. Change it and the drawing follows.':
    'El código del diagrama. Cámbialo y el dibujo lo sigue.',
  'One diagram, three ways to change it':
    'Un diagrama, tres formas de cambiarlo',
  'As code': 'Como código',
  'A few lines of Mermaid syntax in an editor that completes what you type and marks the line that is wrong. The drawing follows while you write.':
    'Unas líneas de sintaxis Mermaid en un editor que completa lo que escribes y marca la línea que está mal. El dibujo te sigue mientras escribes.',
  'Line 4 does not draw yet': 'La línea 4 aún no se dibuja',
  'On the canvas': 'En el lienzo',
  'Click a step to rename it, drag from one step to another to connect them, delete what you select. The code changes with it, and undo covers both.':
    'Haz clic en un paso para renombrarlo, arrastra de un paso a otro para conectarlos y elimina lo que selecciones. El código cambia a la vez, y deshacer sirve para ambos.',
  'Pack the parcel': 'Empaquetar el pedido',
  Ship: 'Enviar',
  Together: 'Juntos',
  "Everyone who has the diagram open edits the same document and sees each other's cursor. Share it with a person by email or with anybody by link.":
    'Todos los que tienen el diagrama abierto editan el mismo documento y ven el cursor de los demás. Compártelo con una persona por correo o con cualquiera por enlace.',
  Grace: 'Grace',
  '2 here now': '2 aquí ahora',
  'And keep it': 'Y consérvalo',
  'Every change is a version you can go back to. Export as SVG, PNG or PDF.':
    'Cada cambio es una versión a la que puedes volver. Exporta como SVG, PNG o PDF.',
  'Sample history': 'Historial de ejemplo',
  By: 'Por',
  When: 'Cuándo',
  '2 min ago': 'hace 2 min',
  '10 min ago': 'hace 10 min',
  'Grace and Ada': 'Grace y Ada',
  Yesterday: 'Ayer',
  'Sheet 02 / 04': 'Hoja 02 / 04',
  'Forgot your password?': '¿Olvidaste tu contraseña?',
  'Check your inbox': 'Revisa tu bandeja de entrada',
  'If an account has this address, we sent it a link to choose a new password. It works once, within an hour.':
    'Si hay una cuenta con esta dirección, le enviamos un enlace para elegir una contraseña nueva. Funciona una vez, durante una hora.',
  'Type the email address of your account. We send it a link to choose a new password.':
    'Escribe el correo de tu cuenta. Le enviamos un enlace para elegir una contraseña nueva.',
  Email: 'Correo electrónico',
  'Send the link': 'Enviar el enlace',
  'Back to signing in': 'Volver a iniciar sesión',
  'Choose a new password': 'Elige una contraseña nueva',
  'Every other session of your account is signed out when you save it.':
    'Al guardarla se cierran todas las demás sesiones de tu cuenta.',
  'New password': 'Contraseña nueva',
  'At least {n} characters.': 'Al menos {n} caracteres.',
  'Save and sign in': 'Guardar e iniciar sesión',
  'Confirming your address': 'Confirmando tu dirección',
  'Sign up again': 'Registrarte de nuevo',
  'Send a new link from Settings': 'Enviar un enlace nuevo desde Ajustes',
  'Your address is confirmed.': 'Tu dirección está confirmada.',
  'Go to your diagrams': 'Ir a tus diagramas',
  'One moment…': 'Un momento…',
  'This link is not complete. Open it again from the email.':
    'Este enlace no está completo. Ábrelo de nuevo desde el correo.',
  'This link has expired or was already used. Ask for a new one.':
    'Este enlace ha caducado o ya se usó. Pide uno nuevo.',
  'Too many attempts. Wait a minute, then try again.':
    'Demasiados intentos. Espera un minuto e inténtalo de nuevo.',
  'Check the fields and try again.': 'Revisa los campos e inténtalo de nuevo.',
  'There is already an account with this email. Sign in instead.':
    'Ya hay una cuenta con este correo. Inicia sesión.',
  'Signing up is not available right now. Try again in a few minutes.':
    'Ahora no es posible registrarse. Inténtalo de nuevo en unos minutos.',
  'Create an account': 'Crear una cuenta',
  'Free, with no limit on diagrams or collaborators.':
    'Gratis, sin límite de diagramas ni colaboradores.',
  'With your username or email, or an account you already have.':
    'Con tu nombre de usuario o correo, o con una cuenta que ya tienes.',
  'We sent a link to {email}. Follow it to create your account: until then, nothing is saved, and the link expires.':
    'Enviamos un enlace a {email}. Síguelo para crear tu cuenta: hasta entonces no se guarda nada, y el enlace caduca.',
  'No email? Look in your spam folder, or sign up again to get a new link.':
    '¿No llega el correo? Mira en la carpeta de spam, o regístrate de nuevo para recibir otro enlace.',
  Username: 'Nombre de usuario',
  '3 to 30 letters, digits, "_" or "-".':
    'De 3 a 30 letras, dígitos, "_" o "-".',
  'Username or email': 'Nombre de usuario o correo',
  Password: 'Contraseña',
  'Create account': 'Crear cuenta',
  'Already have an account?': '¿Ya tienes una cuenta?',
  'New to Freagram?': '¿Nuevo en Freagram?',
  or: 'o',
  'Loading sign-in options': 'Cargando opciones de inicio de sesión',
  'Cannot reach the Freagram API. Check that it is running, then {*}.':
    'No se puede conectar con la API de Freagram. Comprueba que está en marcha y luego {*}.',
  'try again': 'inténtalo de nuevo',
  'Continue with {provider}': 'Continuar con {provider}',
  'If the same verified email is used with Google, GitHub and a password, they sign in to the same Freagram account.':
    'Si se usa el mismo correo verificado con Google, GitHub y una contraseña, todos inician sesión en la misma cuenta de Freagram.',
  'Sheet 00': 'Hoja 00',
  'Your session expired. Sign in again to continue.':
    'Tu sesión ha caducado. Vuelve a iniciar sesión para continuar.',
  'Your account and all of its data have been deleted.':
    'Se han eliminado tu cuenta y todos sus datos.',
  'That username or email and password do not match.':
    'Ese nombre de usuario o correo y la contraseña no coinciden.',
  'This username is taken. Try another one.':
    'Este nombre de usuario ya está en uso. Prueba otro.',
  'An email went to this address a short while ago. Look for it, spam included, or try again later.':
    'Hace poco enviamos un correo a esta dirección. Búscalo, también en spam, o vuelve a intentarlo más tarde.',
  'Confirm your email address first: follow the link we sent when you signed up.':
    'Primero confirma tu correo: sigue el enlace que te enviamos al registrarte.',
  'Sign-in was cancelled. Nothing was shared with Freagram.':
    'Se canceló el inicio de sesión. No se compartió nada con Freagram.',
  'Your email address is not verified with that provider. Verify it there, then try again.':
    'Tu correo no está verificado con ese proveedor. Verifícalo allí y vuelve a intentarlo.',
  'That sign-in attempt expired or was opened in a different browser. Please try again.':
    'Ese intento de inicio de sesión caducó o se abrió en otro navegador. Inténtalo de nuevo.',
  'The sign-in provider did not answer as expected. Please try again.':
    'El proveedor de inicio de sesión no respondió como se esperaba. Inténtalo de nuevo.',
  'That sign-in method is not enabled on this server.':
    'Ese método de inicio de sesión no está activado en este servidor.',
  'That account is already connected to a different Freagram user.':
    'Esa cuenta ya está conectada a otro usuario de Freagram.',
  'You already have an account from that provider connected. Disconnect it first to switch.':
    'Ya tienes conectada una cuenta de ese proveedor. Desconéctala primero para cambiarla.',
  'Sign-in did not complete. Please try again.':
    'El inicio de sesión no se completó. Inténtalo de nuevo.',
  'Page not found': 'Página no encontrada',
  'That address does not lead anywhere. It may have been moved or deleted.':
    'Esa dirección no lleva a ninguna parte. Puede que se haya movido o eliminado.',
  'Not in the set': 'No está en el juego de planos',
  'Connected accounts': 'Cuentas conectadas',
  'The accounts you can sign in with. Keep at least one connected, unless you can sign in with a password.':
    'Las cuentas con las que puedes iniciar sesión. Mantén al menos una conectada, salvo que puedas iniciar sesión con contraseña.',
  '{provider} is now connected.': '{provider} está conectado.',
  Connected: 'Conectada',
  'since {when}': 'desde {when}',
  'Not enabled on this server': 'No activado en este servidor',
  'Not connected': 'No conectada',
  'Disconnect {provider}': 'Desconectar {provider}',
  Disconnect: 'Desconectar',
  'Connect {provider}': 'Conectar {provider}',
  Connect: 'Conectar',
  'Disconnect {provider}?': '¿Desconectar {provider}?',
  'You will no longer be able to sign in to Freagram with {provider}. You can connect it again later.':
    'Ya no podrás iniciar sesión en Freagram con {provider}. Puedes volver a conectarlo más tarde.',
  '{provider} disconnected': '{provider} desconectado',
  'AI assistant': 'Asistente de IA',
  'Let an AI model draft and change diagrams for you, with your own API key from the provider you choose. The assistant is the prompt box on the canvas of every diagram you can edit.':
    'Deja que un modelo de IA redacte y cambie diagramas por ti, con tu propia clave de API del proveedor que elijas. El asistente es el cuadro de texto del lienzo de cada diagrama que puedes editar.',
  Provider: 'Proveedor',
  'Who answers': 'Quién responde',
  'Key saved': 'Clave guardada',
  'Your {provider} API key': 'Tu clave de API de {provider}',
  'A key is saved in this browser:':
    'Hay una clave guardada en este navegador:',
  'Check key': 'Comprobar clave',
  'Remove key': 'Quitar clave',
  'Asking {provider}…': 'Consultando a {provider}…',
  'Replace it with another key': 'Sustituirla por otra clave',
  'API key': 'Clave de API',
  'Create a key in the {*}. What the assistant uses is billed by {provider} to that account.':
    'Crea una clave en {*}. {provider} cobra a esa cuenta lo que use el asistente.',
  '(opens in a new tab)': '(se abre en una pestaña nueva)',
  'Save key': 'Guardar clave',
  "The key is stored in this browser only. It is never sent to Freagram's servers, and neither are your requests or the model's answers.":
    'La clave se guarda solo en este navegador. Nunca se envía a los servidores de Freagram, ni tampoco tus peticiones ni las respuestas del modelo.',
  'When you use the assistant, this page sends your request and the Mermaid source of the diagram you are working on straight to {*}, with your key.':
    'Cuando usas el asistente, esta página envía tu petición y el código Mermaid del diagrama en el que trabajas directamente a {*}, con tu clave.',
  'Anyone who can use this browser profile can read the key. Remove it when you are done on a computer that is not yours.':
    'Cualquiera que pueda usar este perfil del navegador puede leer la clave. Quítala cuando termines en un ordenador que no sea tuyo.',
  'Model the assistant uses': 'Modelo que usa el asistente',
  Default: 'Predeterminado',
  'Another model': 'Otro modelo',
  'Any model id your key can use.':
    'Cualquier ID de modelo que pueda usar tu clave.',
  'Model id': 'ID del modelo',
  'Models your key can use': 'Modelos que puede usar tu clave',
  'Show the models your key can use':
    'Mostrar los modelos que puede usar tu clave',
  'This browser did not keep the key. Check that it allows this site to store data.':
    'Este navegador no conservó la clave. Comprueba que permite a este sitio guardar datos.',
  'Key saved in this browser': 'Clave guardada en este navegador',
  'Key removed from this browser': 'Clave quitada de este navegador',
  'The key could not be checked.': 'No se pudo comprobar la clave.',
  'The key works, and can use {model}.':
    'La clave funciona y puede usar {model}.',
  'A model id is one word, like {example}: letters, digits, dots, slashes and dashes.':
    'Un ID de modelo es una sola palabra, como {example}: letras, dígitos, puntos, barras y guiones.',
  'API keys': 'Claves de API',
  'Keys let AI agents and scripts work with your diagrams through the REST API and the MCP server, as you. Give each agent its own key, so you can revoke one without disturbing the others.':
    'Las claves permiten que agentes de IA y scripts trabajen con tus diagramas a través de la API REST y el servidor MCP, en tu nombre. Da a cada agente su propia clave para poder revocar una sin afectar a las demás.',
  'Your new key “{name}”': 'Tu nueva clave “{name}”',
  'Copy it now. This is the only time it is shown — Freagram does not store the key and cannot show it again.':
    'Cópiala ahora. Es la única vez que se muestra: Freagram no guarda la clave y no puede volver a mostrarla.',
  'Your new API key': 'Tu nueva clave de API',
  'I have stored it': 'Ya la he guardado',
  'Create a key': 'Crear una clave',
  'e.g. Claude Code on my laptop': 'p. ej., Claude Code en mi portátil',
  'What will use this key. Changes it makes show up in version history as “name (API)”.':
    'Qué usará esta clave. Los cambios que haga aparecen en el historial de versiones como “nombre (API)”.',
  'What the key may do': 'Lo que puede hacer la clave',
  'Your keys': 'Tus claves',
  'Loading your API keys': 'Cargando tus claves de API',
  'Could not load your API keys.': 'No se pudieron cargar tus claves de API.',
  'No keys yet. Without a key, nothing but you in this browser can reach your diagrams.':
    'Aún no hay claves. Sin una clave, nadie más que tú en este navegador puede acceder a tus diagramas.',
  'created {when}': 'creada {when}',
  'last used {when}': 'último uso {when}',
  'never used': 'nunca usada',
  'Revoke the key {name}': 'Revocar la clave {name}',
  Revoke: 'Revocar',
  'Give the key a name, so you can recognise it later.':
    'Ponle un nombre a la clave para reconocerla más tarde.',
  'Key copied': 'Clave copiada',
  'Could not copy. Select the key and copy it by hand.':
    'No se pudo copiar. Selecciona la clave y cópiala a mano.',
  'Revoke “{name}”?': '¿Revocar “{name}”?',
  'Whatever uses this key stops working immediately. This cannot be undone — you would have to create a new key and set it up again.':
    'Lo que use esta clave dejará de funcionar de inmediato. No se puede deshacer: tendrías que crear una clave nueva y volver a configurarla.',
  'Revoke key': 'Revocar clave',
  '“{name}” revoked': '“{name}” revocada',
  'Could not revoke the key.': 'No se pudo revocar la clave.',
  'Choose how Freagram looks on this device. The canvas follows it.':
    'Elige cómo se ve Freagram en este dispositivo. El lienzo lo sigue.',
  Theme: 'Tema',
  'The language of the interface on this device. Diagrams stay as they are written.':
    'El idioma de la interfaz en este dispositivo. Los diagramas se quedan tal como están escritos.',
  Light: 'Claro',
  'Bright surfaces': 'Superficies luminosas',
  Dark: 'Oscuro',
  'Easier on the eyes at night': 'Más cómodo para la vista por la noche',
  System: 'Sistema',
  'Follow this device': 'Seguir a este dispositivo',
  'Delete account': 'Eliminar cuenta',
  'Permanently remove your account and everything in it.':
    'Elimina para siempre tu cuenta y todo lo que contiene.',
  'Deleting your account removes your profile, every diagram and folder you own, their version history, share links and API keys. People you collaborate with lose access to your diagrams.':
    'Al eliminar tu cuenta se borran tu perfil, todos los diagramas y carpetas que te pertenecen, su historial de versiones, los enlaces compartidos y las claves de API. Las personas con las que colaboras pierden el acceso a tus diagramas.',
  'This cannot be undone.': 'No se puede deshacer.',
  'Delete my account…': 'Eliminar mi cuenta…',
  'Delete your account?': '¿Eliminar tu cuenta?',
  'Your account and all of its data will be deleted immediately. This cannot be undone.':
    'Tu cuenta y todos sus datos se eliminarán de inmediato. No se puede deshacer.',
  'Sign in with your email address or username and a password, as well as with Google or GitHub.':
    'Inicia sesión con tu correo o nombre de usuario y una contraseña, además de con Google o GitHub.',
  'Change your password': 'Cambiar tu contraseña',
  'Set a password': 'Elegir una contraseña',
  'Your account has no password yet: you sign in with {how}. With one, you can also sign in with {email}.':
    'Tu cuenta aún no tiene contraseña: inicias sesión con {how}. Con una, también podrás iniciar sesión con {email}.',
  'Google or GitHub': 'Google o GitHub',
  'Current password': 'Contraseña actual',
  'Your other sessions are signed out and your API keys are revoked.':
    'Se cierran tus demás sesiones y se revocan tus claves de API.',
  'Change password': 'Cambiar contraseña',
  'Set password': 'Guardar contraseña',
  'Email address': 'Correo electrónico',
  Confirmed: 'Confirmado',
  'Not confirmed': 'Sin confirmar',
  'Diagrams shared with this address reach your account once you confirm it is yours.':
    'Los diagramas compartidos con esta dirección llegan a tu cuenta cuando confirmas que es tuya.',
  'Send the confirmation link': 'Enviar el enlace de confirmación',
  'Password changed. Your other sessions are signed out and your API keys are revoked.':
    'Contraseña cambiada. Se cerraron tus demás sesiones y se revocaron tus claves de API.',
  'Password set. You can now sign in with it too.':
    'Contraseña guardada. Ahora también puedes iniciar sesión con ella.',
  'The current password is not right.': 'La contraseña actual no es correcta.',
  'That is the password you have now. Choose another.':
    'Esa es la contraseña que tienes ahora. Elige otra.',
  'A link was sent a moment ago. Wait a minute before asking again.':
    'Se envió un enlace hace un momento. Espera un minuto antes de pedir otro.',
  'We sent a link to {email}.': 'Enviamos un enlace a {email}.',
  Profile: 'Perfil',
  'How you appear to people you share diagrams with.':
    'Cómo te ven las personas con las que compartes diagramas.',
  'Member since {when}.': 'Miembro desde {when}.',
  'Member since {when}. Your picture and email come from your sign-in provider.':
    'Miembro desde {when}. Tu foto y tu correo vienen de tu proveedor de inicio de sesión.',
  'Display name': 'Nombre visible',
  'Save changes': 'Guardar cambios',
  'Profile updated': 'Perfil actualizado',
  Settings: 'Ajustes',
  'Settings sections': 'Secciones de ajustes',
  'Share “{title}”': 'Compartir “{title}”',
  'Loading who this diagram is shared with':
    'Cargando con quién está compartido este diagrama',
  'Could not load who this diagram is shared with.':
    'No se pudo cargar con quién está compartido este diagrama.',
  People: 'Personas',
  'Email address to invite': 'Correo que invitar',
  'What the invited person can do': 'Lo que podrá hacer la persona invitada',
  Invite: 'Invitar',
  'People you invite get an email with a link, and find the diagram under “Shared with me” — or send them {*}.':
    'Las personas que invitas reciben un correo con un enlace y encuentran el diagrama en “Compartidos conmigo”, o envíales {*}.',
  "the diagram's address": 'la dirección del diagrama',
  'People with access': 'Personas con acceso',
  '{name} (you)': '{name} (tú)',
  Owner: 'Propietario',
  'What {name} can do': 'Lo que puede hacer {name}',
  'Remove {name}': 'Quitar a {name}',
  'Invited — gets access on signing in with this address':
    'Invitada: obtiene acceso al iniciar sesión con esta dirección',
  'What {email} will be able to do': 'Lo que podrá hacer {email}',
  'Cancel the invitation for {email}': 'Cancelar la invitación de {email}',
  'Cancel invitation': 'Cancelar invitación',
  'Share links': 'Enlaces para compartir',
  'Anyone who has a link can view the diagram, without an account. Commenting or editing through a link requires signing in.':
    'Cualquiera que tenga un enlace puede ver el diagrama, sin cuenta. Comentar o editar a través de un enlace requiere iniciar sesión.',
  'What people with the new link can do':
    'Lo que pueden hacer las personas con el nuevo enlace',
  'When the new link expires': 'Cuándo caduca el nuevo enlace',
  'Expires on a date…': 'Caduca en una fecha…',
  'Last day the link works': 'Último día en que funciona el enlace',
  'Create link': 'Crear enlace',
  'No links yet. Only the people above can open this diagram.':
    'Aún no hay enlaces. Solo las personas de arriba pueden abrir este diagrama.',
  'Expired {when} — no longer works': 'Caducó el {when}: ya no funciona',
  'Expires {when}': 'Caduca el {when}',
  'Never expires': 'No caduca nunca',
  'Can edit link': 'Enlace para editar',
  'Can view link': 'Enlace para ver',
  'Revoke the Can edit link': 'Revocar el enlace para editar',
  'Revoke the Can view link': 'Revocar el enlace para ver',
  'Opened in their account by {names}': 'Abierto en su cuenta por {names}',
  Done: 'Listo',
  '{name} can now edit this diagram': '{name} ahora puede editar este diagrama',
  '{name} can now view this diagram': '{name} ahora puede ver este diagrama',
  'Invitation saved. {email} gets access when they sign in.':
    'Invitación guardada. {email} obtiene acceso al iniciar sesión.',
  'Could not invite that person.': 'No se pudo invitar a esa persona.',
  'Could not change what {name} can do.':
    'No se pudo cambiar lo que puede hacer {name}.',
  '{name} no longer has access': '{name} ya no tiene acceso',
  'Could not remove {name}.': 'No se pudo quitar a {name}.',
  'Invitation for {email} cancelled': 'Se canceló la invitación de {email}',
  'Could not create the link.': 'No se pudo crear el enlace.',
  'Revoke this link?': '¿Revocar este enlace?',
  'It stops working immediately for everyone who has it':
    'Deja de funcionar de inmediato para todos los que lo tienen',
  'Revoke link': 'Revocar enlace',
  'Link revoked': 'Enlace revocado',
  'Opening the shared diagram…': 'Abriendo el diagrama compartido…',
  'This link does not lead anywhere': 'Este enlace no lleva a ninguna parte',
  'Check that the address is complete — share links are long and easy to cut short.':
    'Comprueba que la dirección está completa: los enlaces compartidos son largos y es fácil cortarlos.',
  'Go to Freagram': 'Ir a Freagram',
  'This link is no longer active': 'Este enlace ya no está activo',
  'It has expired or was switched off by the owner of the diagram. Ask them for a new link.':
    'Ha caducado o el propietario del diagrama lo desactivó. Pídele un enlace nuevo.',
  'Could not open the diagram': 'No se pudo abrir el diagrama',
  'Freagram home': 'Inicio de Freagram',
  'Shared for editing': 'Compartido para editar',
  'Open in the editor': 'Abrir en el editor',
  'Edit this diagram': 'Editar este diagrama',
  'Keep in “Shared with me”': 'Guardar en “Compartidos conmigo”',
  'Sign in to edit': 'Inicia sesión para editar',
  'This diagram cannot be drawn right now: its source has an error on line {n}. It may be in the middle of being edited — try again in a moment.':
    'Este diagrama no se puede dibujar ahora: su código tiene un error en la línea {n}. Puede que lo estén editando; inténtalo de nuevo en un momento.',
  'This diagram cannot be drawn right now: its source has an error. It may be in the middle of being edited — try again in a moment.':
    'Este diagrama no se puede dibujar ahora: su código tiene un error. Puede que lo estén editando; inténtalo de nuevo en un momento.',
  Reload: 'Recargar',
  'Could not open the diagram.': 'No se pudo abrir el diagrama.',
  'Could not copy the code.': 'No se pudo copiar el código.',
  'Skip to content': 'Saltar al contenido',
  'Freagram — your diagrams': 'Freagram — tus diagramas',
  Main: 'Principal',
  Commands: 'Comandos',
  'Account menu for {name}': 'Menú de la cuenta de {name}',
  'Can view': 'Puede ver',
  Flowchart: 'Diagrama de flujo',
  'Sequence diagram': 'Diagrama de secuencia',
  'Class diagram': 'Diagrama de clases',
  'State diagram': 'Diagrama de estados',
  'Entity relationship': 'Entidad-relación',
  'Gantt chart': 'Diagrama de Gantt',
  'Pie chart': 'Gráfico circular',
  'User journey': 'Recorrido del usuario',
  'Git graph': 'Gráfico de Git',
  Mindmap: 'Mapa mental',
  Timeline: 'Cronología',
  'Quadrant chart': 'Gráfico de cuadrantes',
  'Requirement diagram': 'Diagrama de requisitos',
  'C4 diagram': 'Diagrama C4',
  'Sankey diagram': 'Diagrama de Sankey',
  'XY chart': 'Gráfico XY',
  'Block diagram': 'Diagrama de bloques',
  'Packet diagram': 'Diagrama de paquetes',
  'Architecture diagram': 'Diagrama de arquitectura',
  'Kanban board': 'Tablero kanban',
  'Radar chart': 'Gráfico de radar',
  Treemap: 'Mapa de árbol',
  'Ishikawa (fishbone)': 'Ishikawa (espina de pescado)',
  'Use case diagram': 'Diagrama de casos de uso',
  'Event model': 'Modelo de eventos',
  'Venn diagram': 'Diagrama de Venn',
  'Tree view': 'Vista de árbol',
  'Wardley map': 'Mapa de Wardley',
  'Cynefin framework': 'Marco Cynefin',
  'Railroad diagram': 'Diagrama de ferrocarril',
  'Swimlane diagram': 'Diagrama de carriles',
  ZenUML: 'ZenUML',
  'Top to bottom': 'De arriba abajo',
  'Left to right': 'De izquierda a derecha',
  'Bottom to top': 'De abajo arriba',
  'Right to left': 'De derecha a izquierda',
  'Read diagrams': 'Leer diagramas',
  'Create and change diagrams': 'Crear y cambiar diagramas',
  'List, search, open, validate and render diagrams and folders.':
    'Listar, buscar, abrir, validar y dibujar diagramas y carpetas.',
  'Create, edit, move, delete and restore diagrams and folders.':
    'Crear, editar, mover, eliminar y restaurar diagramas y carpetas.',
  Rectangle: 'Rectángulo',
  Rounded: 'Redondeado',
  Pill: 'Píldora',
  Decision: 'Decisión',
  Circle: 'Círculo',
  Hexagon: 'Hexágono',
  Database: 'Base de datos',
  Subprocess: 'Subproceso',
  'Input / output': 'Entrada / salida',
  Trapezoid: 'Trapecio',
  'Double circle': 'Círculo doble',
  Flag: 'Bandera',
  Arrow: 'Flecha',
  Line: 'Línea',
  'Dotted arrow': 'Flecha punteada',
  'Thick arrow': 'Flecha gruesa',
  Box: 'Caja',
  Person: 'Persona',
  'Dashed arrow (reply)': 'Flecha discontinua (respuesta)',
  'Open arrow (async)': 'Flecha abierta (asíncrona)',
  'Dashed open arrow': 'Flecha abierta discontinua',
  'Cross (lost)': 'Cruz (perdido)',
  'Dashed line': 'Línea discontinua',
  Neutral: 'Neutro',
  Forest: 'Bosque',
  Neo: 'Neo',
  'Neo dark': 'Neo oscuro',
  Redux: 'Redux',
  'Redux dark': 'Redux oscuro',
  'Redux colour': 'Redux color',
  'Redux dark colour': 'Redux oscuro color',
  Tidewater: 'Tidewater',
  Blueline: 'Blueline',
  Blueprint: 'Blueprint',
  Ember: 'Ember',
  Graphite: 'Graphite',
  'List your diagrams, or the ones shared with you, by folder.':
    'Lista tus diagramas, o los compartidos contigo, por carpeta.',
  'Find diagrams by words in their title or Mermaid code.':
    'Busca diagramas por palabras de su título o de su código Mermaid.',
  'Read a diagram: its Mermaid code, version and settings.':
    'Lee un diagrama: su código Mermaid, su versión y sus ajustes.',
  'Create a new diagram from Mermaid code.':
    'Crea un diagrama nuevo a partir de código Mermaid.',
  "Replace a diagram's Mermaid code, safely: never overwrites someone else's newer edit.":
    'Sustituye el código Mermaid de un diagrama de forma segura: nunca sobrescribe un cambio más reciente de otra persona.',
  "Change a diagram's title.": 'Cambia el título de un diagrama.',
  'File a diagram in a folder, or back at the top level.':
    'Archiva un diagrama en una carpeta, o devuélvelo al nivel superior.',
  'Move a diagram to the trash (restorable for 30 days).':
    'Mueve un diagrama a la papelera (se puede restaurar durante 30 días).',
  'Take a diagram back out of the trash.': 'Saca un diagrama de la papelera.',
  'List your folders and how they nest.':
    'Lista tus carpetas y cómo se anidan.',
  'Create a folder, optionally inside another one.':
    'Crea una carpeta, si quieres dentro de otra.',
  'Check Mermaid code and get the line of the first error.':
    'Comprueba código Mermaid y devuelve la línea del primer error.',
  'Get a picture (PNG or SVG) of a diagram or of Mermaid code.':
    'Obtén una imagen (PNG o SVG) de un diagrama o de código Mermaid.',
  "List a diagram's past versions, or read one of them.":
    'Lista las versiones anteriores de un diagrama, o lee una de ellas.',
  'Make a past version current again (as a new version).':
    'Vuelve a hacer actual una versión anterior (como versión nueva).',
  'Create a link that shows a diagram to anyone who has it.':
    'Crea un enlace que muestra un diagrama a cualquiera que lo tenga.',
  Moved: 'Movido',
  'Put back in place': 'Devolver a su sitio',
  'Put back where it was drawn': 'Devolver adonde se dibujó',
  'Drag a node or a group to move it, or a line once it is selected; Shift and an arrow key moves what is selected.':
    'Arrastra un nodo o un grupo para moverlo, o una línea después de seleccionarla; Mayús y una flecha mueven lo seleccionado.',
  'New participant': 'Nuevo participante',
  'New node': 'Nuevo nodo',
  Message: 'Mensaje',
  '{n} selected': '{n} seleccionados',
  'Connect to… (or drag from a handle on the participant)':
    'Conectar con… (o arrastra desde un tirador del participante)',
  'Connect to… (or drag from a handle on the group)':
    'Conectar con… (o arrastra desde un tirador del grupo)',
  'Connect to… (or drag from a handle on the node)':
    'Conectar con… (o arrastra desde un tirador del nodo)',
  'Node “{text}”': 'Nodo «{text}»',
  'Edge “{text}” from “{from}” to “{to}”':
    'Línea «{text}» de «{from}» a «{to}»',
  'Edge from “{from}” to “{to}”': 'Línea de «{from}» a «{to}»',
  'Group “{text}”': 'Grupo «{text}»',
  'Only nodes can be put into a group.': 'Solo los nodos pueden agruparse.',
  'That cannot be done to this part of a flowchart.':
    'Eso no se puede hacer con esta parte del diagrama de flujo.',
  'That change could not be written into the code.':
    'Ese cambio no se pudo escribir en el código.',
  'Participant “{text}”': 'Participante «{text}»',
  'Message “{text}” between “{from}” and “{to}”':
    'Mensaje «{text}» entre «{from}» y «{to}»',
  'Message “{text}” from “{from}” to “{to}”':
    'Mensaje «{text}» de «{from}» a «{to}»',
  'Note “{text}”': 'Nota «{text}»',
  'Sequence diagrams have no groups to edit here.':
    'Los diagramas de secuencia no tienen grupos que editar aquí.',
  'That cannot be done to this part of a sequence diagram.':
    'Eso no se puede hacer con esta parte del diagrama de secuencia.',
  'That node is no longer in the diagram.':
    'Ese nodo ya no está en el diagrama.',
  'A node needs some text.': 'Un nodo necesita algo de texto.',
  'That is not a shape to choose.': 'Esa no es una forma que se pueda elegir.',
  'One of the two is no longer in the diagram.':
    'Uno de los dos ya no está en el diagrama.',
  'That edge is no longer in the diagram.':
    'Esa línea ya no está en el diagrama.',
  'Select the nodes to group first.':
    'Primero selecciona los nodos que quieres agrupar.',
  'These nodes are in different groups. Ungroup them first, or pick nodes from one group.':
    'Estos nodos están en grupos distintos. Desagrúpalos primero o elige nodos de un solo grupo.',
  'That group is no longer in the diagram.':
    'Ese grupo ya no está en el diagrama.',
  'A group needs a title.': 'Un grupo necesita un título.',
  'That participant is no longer in the diagram.':
    'Ese participante ya no está en el diagrama.',
  'A participant needs a name.': 'Un participante necesita un nombre.',
  "That name has characters a participant's name cannot have. Try letters, digits and spaces.":
    'Ese nombre tiene caracteres que no puede tener un participante. Prueba con letras, números y espacios.',
  'This participant has a look set in the code.':
    'El aspecto de este participante está definido en el código.',
  'That message is no longer in the diagram.':
    'Ese mensaje ya no está en el diagrama.',
  'That note is no longer in the diagram.':
    'Esa nota ya no está en el diagrama.',
  'A note needs some text.': 'Una nota necesita algo de texto.',
  'Steps, decisions and the paths between them.':
    'Pasos, decisiones y los caminos entre ellos.',
  'Request flow': 'Flujo de una solicitud',
  'Who talks to whom, and in what order.':
    'Quién habla con quién y en qué orden.',
  'Saving a diagram': 'Guardar un diagrama',
  'Types, their members and how they relate.':
    'Tipos, sus miembros y cómo se relacionan.',
  'Domain model': 'Modelo de dominio',
  'The states something can be in and what moves it on.':
    'Los estados en que puede estar algo y qué lo hace avanzar.',
  'Document lifecycle': 'Ciclo de vida de un documento',
  'Tables, columns and the relationships between them.':
    'Tablas, columnas y las relaciones entre ellas.',
  'Data model': 'Modelo de datos',
  'A schedule: tasks, durations and dependencies.':
    'Un calendario: tareas, duraciones y dependencias.',
  'Launch plan': 'Plan de lanzamiento',
  'How a whole divides into parts.': 'Cómo se divide un todo en partes.',
  'Where the time goes': 'En qué se va el tiempo',
  'The steps a person takes and how each one feels.':
    'Los pasos que da una persona y cómo vive cada uno.',
  'A first diagram': 'Un primer diagrama',
  'Commits, branches and merges.': 'Commits, ramas y fusiones.',
  'Release branches': 'Ramas de versión',
  'Ideas branching out from a central topic.':
    'Ideas que se ramifican desde un tema central.',
  'Product map': 'Mapa del producto',
  'Events in the order they happen.': 'Sucesos en el orden en que ocurren.',
  'Project milestones': 'Hitos del proyecto',
  'Items placed on two axes, in four quadrants.':
    'Elementos situados en dos ejes y cuatro cuadrantes.',
  'Feature prioritisation': 'Priorización de funciones',
  'Requirements and the elements that satisfy them.':
    'Requisitos y los elementos que los cumplen.',
  'Product requirements': 'Requisitos del producto',
  'C4 context': 'Contexto C4',
  'A system, its users and the systems around it.':
    'Un sistema, sus usuarios y los sistemas que lo rodean.',
  'System context': 'Contexto del sistema',
  'Flows between stages, sized by quantity.':
    'Flujos entre etapas con su tamaño según la cantidad.',
  'Sign-up funnel': 'Embudo de registro',
  'Bars and lines on a pair of axes.': 'Barras y líneas sobre un par de ejes.',
  'Diagrams per month': 'Diagramas por mes',
  'Blocks arranged on a grid, with links.':
    'Bloques en una cuadrícula con sus enlaces.',
  'System blocks': 'Bloques del sistema',
  'The bit layout of a network packet or binary format.':
    'La disposición de bits de un paquete de red o un formato binario.',
  'Message frame': 'Trama de mensaje',
  'Services, groups and how they connect.':
    'Servicios, grupos y cómo se conectan.',
  'Service architecture': 'Arquitectura de servicios',
  'Work items moving through columns.': 'Tareas que avanzan por columnas.',
  'Team board': 'Tablero del equipo',
  'Several measures compared around a circle.':
    'Varias medidas comparadas alrededor de un círculo.',
  'Release comparison': 'Comparación de versiones',
  'Nested rectangles sized by value.':
    'Rectángulos anidados con tamaño según su valor.',
  'Storage breakdown': 'Desglose del almacenamiento',
  'Possible causes of a problem, grouped by category.':
    'Posibles causas de un problema agrupadas por categoría.',
  'Slow page load': 'Carga lenta de la página',
  'Actors and the things they can do.': 'Actores y lo que pueden hacer.',
  'Use cases': 'Casos de uso',
  'Screens, commands, events and read models over time.':
    'Pantallas, comandos, eventos y modelos de lectura a lo largo del tiempo.',
  'Sharing a diagram': 'Compartir un diagrama',
  'Sets and where they overlap.': 'Conjuntos y dónde se solapan.',
  'A good diagram tool': 'Una buena herramienta de diagramas',
  'A file or folder hierarchy.': 'Una jerarquía de archivos o carpetas.',
  'Repository layout': 'Estructura del repositorio',
  'A value chain plotted against evolution.':
    'Una cadena de valor trazada frente a su evolución.',
  'Diagramming service': 'Servicio de diagramas',
  'Sorting problems by how predictable they are.':
    'Clasificar problemas según lo predecibles que son.',
  'Triage for incoming work': 'Triaje del trabajo entrante',
  'A grammar drawn as tracks (EBNF).':
    'Una gramática dibujada como vías (EBNF).',
  'Version number grammar': 'Gramática del número de versión',
  'A flow split into lanes by who does each step.':
    'Un flujo dividido en carriles según quién hace cada paso.',
  'Review workflow': 'Flujo de revisión',
  Start: 'Inicio',
  'Do the thing': 'Hacerlo',
  'Skip it': 'Omitirlo',
  Yes: 'Sí',
  No: 'No',
  'Request received': 'Solicitud recibida',
  'Signed in?': '¿Ha iniciado sesión?',
  'Load diagram': 'Cargar el diagrama',
  'Redirect to sign-in': 'Redirigir al inicio de sesión',
  'Render on canvas': 'Dibujar en el lienzo',
  User: 'Usuario',
  'Web app': 'Aplicación web',
  'Edit diagram': 'Editar el diagrama',
  'Save new version': 'Guardar una versión nueva',
  Updated: 'Actualizado',
  'Conflicting edits return 409': 'Las ediciones en conflicto devuelven 409',
  submit: 'enviar',
  'request changes': 'pedir cambios',
  approve: 'aprobar',
  publish: 'publicar',
  'reviewer opens': 'el revisor lo abre',
  'Product launch': 'Lanzamiento del producto',
  Design: 'Diseño',
  Research: 'Investigación',
  Wireframes: 'Bocetos',
  Build: 'Desarrollo',
  Backend: 'Backend',
  Frontend: 'Frontend',
  Launch: 'Lanzamiento',
  Beta: 'Beta',
  'Public release': 'Publicación',
  Building: 'Desarrollo',
  Reviewing: 'Revisiones',
  Meetings: 'Reuniones',
  Planning: 'Planificación',
  Support: 'Soporte',
  'Getting started': 'Primeros pasos',
  'Pick a template': 'Elegir una plantilla',
  'Write Mermaid': 'Escribir Mermaid',
  'See it render live': 'Verlo dibujarse al momento',
  Sharing: 'Compartir',
  'Invite a teammate': 'Invitar a un compañero',
  'Edit together': 'Editar juntos',
  Visitor: 'Visitante',
  Author: 'Autor',
  Teammate: 'Compañero',
  Editor: 'Editor',
  'Code panel': 'Panel de código',
  'Live canvas': 'Lienzo en vivo',
  'Visual editing': 'Edición visual',
  Collaboration: 'Colaboración',
  'Live cursors': 'Cursores en vivo',
  Agents: 'Agentes',
  Foundation: 'Base',
  'Week 1': 'Semana 1',
  'Week 2': 'Semana 2',
  'Week 3': 'Semana 3',
  'Week 4': 'Semana 4',
  'Week 5': 'Semana 5',
  'Week 6': 'Semana 6',
  Workspace: 'Espacio de trabajo',
  'Sign-in': 'Inicio de sesión',
  Sessions: 'Sesiones',
  Product: 'Producto',
  Dashboard: 'Panel',
  Reach: 'Alcance',
  'Agent API': 'API para agentes',
  'Low effort': 'Poco esfuerzo',
  'High effort': 'Mucho esfuerzo',
  'Low impact': 'Poco impacto',
  'High impact': 'Mucho impacto',
  'Plan carefully': 'Planificar con cuidado',
  'Do first': 'Hacer primero',
  'Maybe later': 'Quizá más adelante',
  Reconsider: 'Replantear',
  'Live preview': 'Vista previa en vivo',
  'Visual editor': 'Editor visual',
  'Custom fonts': 'Fuentes propias',
  'Plugin system': 'Sistema de plugins',
  'Users can create any number of diagrams':
    'Los usuarios pueden crear tantos diagramas como quieran',
  'Agents can do everything a person can':
    'Los agentes pueden hacer todo lo que hace una persona',
  'System context for Freagram': 'Contexto del sistema de Freagram',
  'Writes and shares diagrams': 'Escribe y comparte diagramas',
  'AI agent': 'Agente de IA',
  'Creates and edits diagrams through the API':
    'Crea y edita diagramas mediante la API',
  'Mermaid diagramming with real-time collaboration':
    'Diagramas Mermaid con colaboración en tiempo real',
  'Identity provider': 'Proveedor de identidad',
  'Google or GitHub sign-in': 'Inicio de sesión con Google o GitHub',
  'Edits diagrams in': 'Edita diagramas en',
  Calls: 'Llama a',
  'Authenticates with': 'Se autentica con',
  'Diagrams created per month': 'Diagramas creados por mes',
  Browser: 'Navegador',
  Renderer: 'Renderizador',
  Version: 'Versión',
  Type: 'Tipo',
  Length: 'Longitud',
  'Sequence number': 'Número de secuencia',
  Checksum: 'Suma de comprobación',
  'Payload (variable)': 'Carga útil (variable)',
  Backlog: 'Pendientes',
  'More diagram themes': 'Más temas de diagrama',
  'In progress': 'En curso',
  'Visual editor for sequence diagrams':
    'Editor visual para diagramas de secuencia',
  'In review': 'En revisión',
  'PDF export': 'Exportar a PDF',
  Speed: 'Velocidad',
  'Ease of use': 'Facilidad de uso',
  Themes: 'Temas',
  'This release': 'Esta versión',
  'Last release': 'Versión anterior',
  Storage: 'Almacenamiento',
  Flowcharts: 'Diagramas de flujo',
  Sequence: 'Secuencia',
  Class: 'Clases',
  Versions: 'Versiones',
  Exports: 'Exportaciones',
  'Large bundle': 'Paquete grande',
  'Unoptimised images': 'Imágenes sin optimizar',
  'Slow queries': 'Consultas lentas',
  'No caching': 'Sin caché',
  Network: 'Red',
  'High latency': 'Latencia alta',
  'No compression': 'Sin compresión',
  Process: 'Proceso',
  'No performance budget': 'Sin presupuesto de rendimiento',
  Viewer: 'Lector',
  'Create a diagram': 'Crear un diagrama',
  'Edit a diagram': 'Editar un diagrama',
  'Share a diagram': 'Compartir un diagrama',
  'View a diagram': 'Ver un diagrama',
  'What makes a good diagram tool':
    'Qué hace buena a una herramienta de diagramas',
  'Pleasant to use together': 'Agradable de usar en equipo',
  'Works with agents': 'Funciona con agentes',
  'Fits in a pipeline': 'Encaja en un pipeline',
  'The goal': 'El objetivo',
  'Explore with a prototype': 'Explorar con un prototipo',
  'Run a small experiment': 'Hacer un experimento pequeño',
  'Ask a specialist': 'Consultar a un especialista',
  'Analyse the data': 'Analizar los datos',
  'Follow the checklist': 'Seguir la lista de comprobación',
  'Apply the known fix': 'Aplicar la solución conocida',
  'Stabilise first': 'Estabilizar primero',
  'Break the problem down': 'Dividir el problema',
  'Version number': 'Número de versión',
  'Draft diagram': 'Borrador del diagrama',
  Revise: 'Revisar',
  Review: 'Revisión',
  'Validate syntax': 'Validar la sintaxis',
  Valid: 'Válido',
  Errors: 'Errores',
  'Changes requested': 'Cambios pedidos',
  'Untitled diagram': 'Diagrama sin título',
  'User guide — Freagram': 'Guía de uso — Freagram',
  'Keyboard shortcuts — Freagram': 'Atajos de teclado — Freagram',
  Help: 'Ayuda',
  'Keyboard shortcuts': 'Atajos de teclado',
  Shortcuts: 'Atajos',
  'Use the light theme': 'Usar el tema claro',
  'Use the dark theme': 'Usar el tema oscuro',
  'Follow this device’s theme': 'Seguir el tema de este dispositivo',
  'AI assistant settings': 'Ajustes del asistente de IA',
  'Keyboard shortcut settings': 'Ajustes de atajos de teclado',
  'Press the new keys… (Esc to cancel)':
    'Pulsa las teclas nuevas… (Esc para cancelar)',
  'No shortcut': 'Sin atajo',
  'Change the keys for “{action}”': 'Cambiar las teclas de «{action}»',
  'Listening…': 'Escuchando…',
  'Remove the keys for “{action}”': 'Quitar las teclas de «{action}»',
  'Put back the keys for “{action}”': 'Restablecer las teclas de «{action}»',
  'Same keys as “{action}”: only one of them will work.':
    'Mismas teclas que «{action}»: solo funcionará una de las dos.',
  Always: 'Siempre',
  'These keys cannot be changed.': 'Estas teclas no se pueden cambiar.',
  'Work without reaching for the mouse. You can change any of these keys.':
    'Trabaja sin tocar el ratón. Puedes cambiar cualquiera de estas teclas.',
  'Open the user guide': 'Abrir la guía de uso',
  'Change shortcuts': 'Cambiar atajos',
  'Editing on the canvas': 'Edición en el lienzo',
  'When the diagram has the focus (click on it first).':
    'Cuando el diagrama tiene el foco (haz clic en él primero).',
  Shapes: 'Formas',
  'Give the selected node a shape.': 'Da una forma al nodo seleccionado.',
  'Moving around': 'Moverse',
  'Zoom and fit the drawing, when it has the focus.':
    'Ampliar y ajustar el dibujo cuando tiene el foco.',
  'Anywhere in the editor, even while typing code.':
    'En cualquier parte del editor, incluso mientras escribes código.',
  Everywhere: 'En todas partes',
  'On any page, when you are not typing.':
    'En cualquier página, cuando no estás escribiendo.',
  'Add a node connected from the selected one':
    'Añadir un nodo conectado desde el seleccionado',
  'Edit the text of what is selected': 'Editar el texto de lo seleccionado',
  'Connect the selected one to…': 'Conectar lo seleccionado con…',
  'Choose a shape or line style': 'Elegir una forma o un estilo de línea',
  'Select everything': 'Seleccionar todo',
  'Select the next thing': 'Seleccionar lo siguiente',
  'Select the previous thing': 'Seleccionar lo anterior',
  'Put the selection into a group': 'Agrupar la selección',
  'Delete what is selected': 'Eliminar lo seleccionado',
  'Select nothing': 'No seleccionar nada',
  'Fit the drawing to the window': 'Ajustar el dibujo a la ventana',
  'Actual size': 'Tamaño real',
  'Save a version now': 'Guardar una versión ahora',
  'Show or hide the code': 'Mostrar u ocultar el código',
  'Clear the whole diagram': 'Vaciar todo el diagrama',
  'Show or hide the version history':
    'Mostrar u ocultar el historial de versiones',
  'Show the keyboard shortcuts': 'Mostrar los atajos de teclado',
  'New diagram (on the diagrams page)':
    'Nuevo diagrama (en la página de diagramas)',
  'Move what is selected': 'Mover lo seleccionado',
  'Pan the drawing': 'Desplazar el dibujo',
  'Select more than one': 'Seleccionar varios',
  'Empty diagram': 'Diagrama vacío',
  'Nothing on it at all: a flowchart to fill from scratch.':
    'Sin nada: un diagrama de flujo para llenar desde cero.',
  'Clear all': 'Vaciar todo',
  'Clear the whole diagram?': '¿Vaciar todo el diagrama?',
  'Every node, line, label and group goes, for everyone editing it. Undo (Ctrl/⌘ + Z) or the version history brings it back.':
    'Desaparecen todos los nodos, líneas, etiquetas y grupos, para todos los que lo editan. Deshacer (Ctrl/⌘ + Z) o el historial de versiones lo recuperan.',
  'Freagram turns text into diagrams. You write Mermaid code (or draw on the canvas), and the picture updates as you go.':
    'Freagram convierte texto en diagramas. Escribes código Mermaid (o dibujas en el lienzo) y la imagen se actualiza al momento.',
  'Press “New diagram” on the diagrams page and pick a starting point: a template for any kind of Mermaid diagram, a small starter flowchart, or an empty diagram.':
    'Pulsa «Nuevo diagrama» en la página de diagramas y elige un punto de partida: una plantilla para cualquier tipo de diagrama Mermaid, un pequeño diagrama de flujo inicial o un diagrama vacío.',
  'Templates in your language': 'Plantillas en tu idioma',
  'Templates and starter diagrams are written in the language you chose for Freagram, so the labels on a new diagram are ready to read.':
    'Las plantillas y los diagramas iniciales se escriben en el idioma que elegiste para Freagram, así que las etiquetas de un diagrama nuevo se leen sin más.',
  'Everything is saved for you': 'Todo se guarda solo',
  'Changes are saved automatically a moment after you stop typing. The status next to the title tells you when everything is saved.':
    'Los cambios se guardan automáticamente poco después de que dejas de escribir. El estado junto al título te indica cuándo está todo guardado.',
  'Choose your language': 'Elige tu idioma',
  'Freagram is available in English, Japanese, Chinese, Korean and Spanish. Change it in Settings → Appearance.':
    'Freagram está disponible en inglés, japonés, chino, coreano y español. Cámbialo en Ajustes → Apariencia.',
  'Appearance settings': 'Ajustes de apariencia',
  'Your diagrams': 'Tus diagramas',
  'The diagrams page keeps your work organised and easy to find.':
    'La página de diagramas mantiene tu trabajo ordenado y fácil de encontrar.',
  Previews: 'Vistas previas',
  'Each card shows a small picture of the diagram, so you can recognise it at a glance. A diagram that cannot be drawn shows its first lines of code instead.':
    'Cada tarjeta muestra una pequeña imagen del diagrama para reconocerlo de un vistazo. Si un diagrama no se puede dibujar, muestra sus primeras líneas de código.',
  'Create folders in the sidebar, then drag a diagram onto a folder, or use “Move to…” in its menu. Folders can hold other folders.':
    'Crea carpetas en la barra lateral y arrastra un diagrama a una carpeta, o usa «Mover a…» en su menú. Las carpetas pueden contener otras carpetas.',
  'Click the star on a diagram to keep it in Favourites, one click away in the sidebar.':
    'Pulsa la estrella de un diagrama para guardarlo en Favoritos, a un clic en la barra lateral.',
  'Search, sort and view': 'Buscar, ordenar y ver',
  'Search by title or by text in the code, sort by last edited, newest, oldest or title, and switch between a grid and a list.':
    'Busca por título o por texto del código, ordena por última edición, más recientes, más antiguos o título, y cambia entre cuadrícula y lista.',
  'A diagram you delete goes to the Trash for 30 days. Restore it from there, or delete it for good.':
    'Un diagrama que eliminas pasa 30 días en la papelera. Desde ahí puedes restaurarlo o borrarlo para siempre.',
  'Diagrams other people shared with you are listed under “Shared with me”. Make a copy of your own if you want to change one freely.':
    'Los diagramas que otros te compartieron aparecen en «Compartidos conmigo». Haz una copia propia si quieres cambiar uno libremente.',
  'The editor': 'El editor',
  'The code is on the left and the drawing on the right. Both always show the same diagram.':
    'El código está a la izquierda y el dibujo a la derecha. Ambos muestran siempre el mismo diagrama.',
  'Write Mermaid code': 'Escribir código Mermaid',
  'Type in the code panel and the drawing follows. Suggestions appear as you type; press Enter to take one.':
    'Escribe en el panel de código y el dibujo te sigue. Mientras escribes aparecen sugerencias; pulsa Enter para usar una.',
  'Fix mistakes quickly': 'Corrige errores rápido',
  'When the code has an error, a message under the code says what is wrong. Click the line number to jump to it.':
    'Cuando el código tiene un error, un mensaje debajo explica qué falla. Pulsa el número de línea para ir a ella.',
  'Make room': 'Haz sitio',
  'Drag the border between code and drawing to resize them, or hide the code to give the drawing the whole window.':
    'Arrastra el borde entre el código y el dibujo para cambiar su tamaño, u oculta el código para dar al dibujo toda la ventana.',
  'Click the title at the top of the editor to change it.':
    'Pulsa el título en la parte superior del editor para cambiarlo.',
  'Removes every node, line and label at once, keeping only the diagram type. You are asked first, and Undo brings everything back.':
    'Quita todos los nodos, líneas y etiquetas a la vez y deja solo el tipo de diagrama. Antes se te pregunta, y Deshacer lo recupera todo.',
  'Undo and redo': 'Deshacer y rehacer',
  'Undo works for everything, whether you typed it or changed it on the canvas.':
    'Deshacer funciona con todo, tanto si lo escribiste como si lo cambiaste en el lienzo.',
  'Flowcharts, sequence diagrams and ER diagrams can also be edited directly on the drawing, with the toolbar above it. Every change is written into the code for you.':
    'Los diagramas de flujo, de secuencia y ER también se editan directamente sobre el dibujo, con la barra de herramientas de arriba. Cada cambio se escribe en el código por ti.',
  'Click a node, line or group to select it. Hold Shift to select more than one, or use the Select menu in the toolbar.':
    'Pulsa un nodo, una línea o un grupo para seleccionarlo. Mantén Mayús para seleccionar varios, o usa el menú Seleccionar de la barra.',
  'Add nodes': 'Añadir nodos',
  'Press “Add node” to place a new node. With a node selected, “Add a connected node” adds one already linked to it.':
    'Pulsa «Añadir nodo» para colocar uno nuevo. Con un nodo seleccionado, «Añadir un nodo conectado» añade uno ya unido a él.',
  'Double-click something, or select it and press Enter, to change its text. Enter saves it, Escape cancels.':
    'Haz doble clic en algo, o selecciónalo y pulsa Enter, para cambiar su texto. Enter lo guarda y Esc cancela.',
  'Shapes and line styles': 'Formas y estilos de línea',
  'Open the shape menu to see each shape drawn next to its name: rectangle, decision, database and more. For lines, choose arrows, dotted or thick lines.':
    'Abre el menú de formas para ver cada forma dibujada junto a su nombre: rectángulo, decisión, base de datos y más. Para las líneas, elige flechas, punteadas o gruesas.',
  'Drag from one of the small handles on the edge of a node to another node, or choose “Connect to…” from the toolbar.':
    'Arrastra desde uno de los tiradores del borde de un nodo hasta otro nodo, o elige «Conectar a…» en la barra.',
  'Move things around': 'Mueve las cosas',
  'Drag nodes, lines and groups to where you want them; lines stay attached. Shift and an arrow key moves the selection a little. “Put back in place” returns it to where Mermaid drew it.':
    'Arrastra nodos, líneas y grupos adonde quieras; las líneas siguen unidas. Mayús y una flecha mueven un poco la selección. «Devolver a su sitio» lo deja donde lo dibujó Mermaid.',
  Groups: 'Grupos',
  'Select nodes and press “Group” to put them in a box with a title. “Ungroup” takes the box away and keeps what was inside.':
    'Selecciona nodos y pulsa «Agrupar» para meterlos en una caja con título. «Desagrupar» quita la caja y conserva lo de dentro.',
  'Select what you want to remove and press Delete.':
    'Selecciona lo que quieres quitar y pulsa Supr.',
  'Moving around the drawing': 'Moverse por el dibujo',
  'Big diagrams are easy to explore.':
    'Los diagramas grandes se exploran con facilidad.',
  Zoom: 'Zoom',
  'Scroll the mouse wheel over the drawing, pinch on a trackpad, or use the buttons in the corner of the canvas.':
    'Gira la rueda del ratón sobre el dibujo, pellizca en el panel táctil o usa los botones de la esquina del lienzo.',
  Pan: 'Desplazar',
  'Drag an empty part of the canvas, or use the arrow keys.':
    'Arrastra una parte vacía del lienzo o usa las flechas.',
  'Fit and actual size': 'Ajustar y tamaño real',
  'Fit shows the whole diagram in the window; 1:1 shows it at its real size.':
    'Ajustar muestra todo el diagrama en la ventana; 1:1 lo muestra a su tamaño real.',
  'Show only the drawing, using the whole screen.':
    'Muestra solo el dibujo, usando toda la pantalla.',
  'Look and layout': 'Aspecto y disposición',
  'Change how a diagram looks without touching its content.':
    'Cambia el aspecto de un diagrama sin tocar su contenido.',
  'Diagram theme': 'Tema del diagrama',
  'Pick a theme from the palette button above the drawing. The theme is saved with the diagram and used in exports.':
    'Elige un tema con el botón de paleta sobre el dibujo. El tema se guarda con el diagrama y se usa al exportar.',
  'For flowcharts, class, state and similar diagrams, choose between Dagre and ELK to arrange the drawing in different ways.':
    'En diagramas de flujo, de clases, de estados y similares, elige entre Dagre y ELK para ordenar el dibujo de distintas formas.',
  'Flowcharts can run top to bottom, bottom to top, left to right or right to left.':
    'Los diagramas de flujo pueden ir de arriba abajo, de abajo arriba, de izquierda a derecha o de derecha a izquierda.',
  'Light and dark': 'Claro y oscuro',
  'Switch the whole app between light and dark with the sun and moon button, or follow your device in Settings.':
    'Cambia toda la aplicación entre claro y oscuro con el botón del sol y la luna, o sigue a tu dispositivo en Ajustes.',
  'Working together': 'Trabajar en equipo',
  'Share a diagram and edit it at the same time as others, like a shared document.':
    'Comparte un diagrama y edítalo a la vez que otros, como un documento compartido.',
  'Press Share to invite people by email, and decide whether each person can edit or only view. You can also create a link that anyone can open.':
    'Pulsa Compartir para invitar por correo y decide si cada persona puede editar o solo ver. También puedes crear un enlace que cualquiera pueda abrir.',
  'Live editing': 'Edición en directo',
  'Everyone’s changes appear for everyone at once, in the code and on the canvas.':
    'Los cambios de cada persona aparecen para todos al instante, en el código y en el lienzo.',
  'See who is there': 'Ve quién está',
  'The faces at the top show who has the diagram open. Their mouse pointers, cursors in the code and selections on the canvas are shown with their names.':
    'Las caras de arriba muestran quién tiene el diagrama abierto. Sus punteros, sus cursores en el código y sus selecciones en el lienzo se ven con su nombre.',
  'Freagram keeps earlier versions, so nothing is ever lost.':
    'Freagram guarda las versiones anteriores, así que nunca se pierde nada.',
  'Browse versions': 'Ver versiones',
  'Open History to see earlier versions with who made them and when. Click one to preview it.':
    'Abre Historial para ver versiones anteriores, con quién y cuándo las hizo. Pulsa una para previsualizarla.',
  'Restoring a version makes it current again as a new version; the newer ones stay in the history.':
    'Restaurar una versión la vuelve actual como versión nueva; las más recientes siguen en el historial.',
  'Mark the current state as a version you can come back to.':
    'Marca el estado actual como una versión a la que puedes volver.',
  'Take your diagram anywhere.': 'Lleva tu diagrama a cualquier parte.',
  'Pictures and documents': 'Imágenes y documentos',
  'Export as SVG (sharp at any size), PNG (an image for slides and chats) or PDF (for printing), from the Export menu.':
    'Desde el menú Exportar, exporta en SVG (nítido a cualquier tamaño), PNG (una imagen para diapositivas y chats) o PDF (para imprimir).',
  'Copy the code': 'Copiar el código',
  'Copy the Mermaid code to paste it into GitHub, Notion, Markdown files and other tools that understand Mermaid.':
    'Copia el código Mermaid para pegarlo en GitHub, Notion, archivos Markdown y otras herramientas que entienden Mermaid.',
  'Describe what you want in plain words and let AI draw or change the diagram.':
    'Describe lo que quieres con palabras sencillas y deja que la IA dibuje o cambie el diagrama.',
  'Type a request in the assistant bar under the drawing, such as “add a step for payment”. The result goes into the code like any other edit.':
    'Escribe una petición en la barra del asistente bajo el dibujo, como «añade un paso de pago». El resultado entra en el código como cualquier otra edición.',
  'Fix errors': 'Corregir errores',
  'When the code has an error, “Fix the error with AI” suggests a correction.':
    'Cuando el código tiene un error, «Corregir el error con IA» propone un arreglo.',
  'Your own key': 'Tu propia clave',
  'The assistant uses your own AI provider API key, kept in this browser. Add it in Settings → AI assistant.':
    'El asistente usa tu propia clave de API de un proveedor de IA, guardada en este navegador. Añádela en Ajustes → Asistente de IA.',
  'AI agents and the API': 'Agentes de IA y la API',
  'Agents and scripts can do everything you can: create, read, edit and share diagrams.':
    'Los agentes y los scripts pueden hacer todo lo que haces tú: crear, leer, editar y compartir diagramas.',
  'Follow the steps on the “Connect an AI agent” page to use Freagram from tools that support MCP.':
    'Sigue los pasos de la página «Conectar un agente de IA» para usar Freagram desde herramientas compatibles con MCP.',
  'Create keys with only the access they need, and remove a key at any time.':
    'Crea claves con solo el acceso que necesitan y elimina una cuando quieras.',
  'Almost everything has a shortcut, and you can change any of them to keys you like.':
    'Casi todo tiene un atajo, y puedes cambiar cualquiera a las teclas que prefieras.',
  'See every shortcut': 'Ver todos los atajos',
  'Press ? on any page to see the list.':
    'Pulsa ? en cualquier página para ver la lista.',
  'Shapes from the keyboard': 'Formas desde el teclado',
  'With a node selected, Shift and a number gives it a shape: 1 rectangle, 2 rounded, 3 pill, 4 decision, and so on.':
    'Con un nodo seleccionado, Mayús y un número le dan forma: 1 rectángulo, 2 redondeado, 3 píldora, 4 decisión, etcétera.',
  'Choose your own keys': 'Elige tus propias teclas',
  'In Settings → Keyboard shortcuts, press “Change” next to an action and then the keys you want. Freagram warns you when two actions share the same keys.':
    'En Ajustes → Atajos de teclado, pulsa «Cambiar» junto a una acción y luego las teclas que quieras. Freagram te avisa si dos acciones comparten teclas.',
  'Jump anywhere and do anything by typing.':
    'Ve a cualquier sitio y haz cualquier cosa escribiendo.',
  'Open it': 'Ábrela',
  'Press Ctrl/⌘ + K, type a few letters of a page or an action, and press Enter.':
    'Pulsa Ctrl/⌘ + K, escribe unas letras de una página o una acción y pulsa Enter.',
  'Pages by number': 'Páginas por número',
  'Every page has a number, like the sheets of a drawing set. Type the number in the palette to go there.':
    'Cada página tiene un número, como las hojas de un juego de planos. Escribe el número en la paleta para ir allí.',
  'Open Settings from the menu under your picture.':
    'Abre Ajustes desde el menú de tu foto.',
  'Profile and sign-in': 'Perfil e inicio de sesión',
  'Change the name others see, set a password, and link your Google or GitHub account.':
    'Cambia el nombre que ven los demás, define una contraseña y vincula tu cuenta de Google o GitHub.',
  'Theme and language, kept on this device.':
    'Tema e idioma, guardados en este dispositivo.',
  'Deleting your account removes your diagrams for good. This cannot be undone.':
    'Eliminar tu cuenta borra tus diagramas para siempre. No se puede deshacer.',
  'User guide': 'Guía de uso',
  'Everything Freagram can do, and how to do it. Shortcuts shown here follow your own settings.':
    'Todo lo que Freagram puede hacer y cómo hacerlo. Los atajos que ves aquí siguen tus propios ajustes.',
  'Search the guide': 'Buscar en la guía',
  Contents: 'Contenido',
  'Nothing in the guide matches “{query}”.':
    'Nada en la guía coincide con «{query}».',
  'Choose the keys for what you do most. They are kept on this device. Press ? anywhere to see them.':
    'Elige las teclas para lo que más haces. Se guardan en este dispositivo. Pulsa ? en cualquier sitio para verlas.',
  'Put back every shortcut': 'Restablecer todos los atajos',
  'Share diagrams': 'Compartir diagramas',
  'Invite people to diagrams, change their role and make share links.':
    'Invitar a personas a diagramas, cambiar su rol y crear enlaces para compartir.',
  'Read, change and share diagrams': 'Leer, cambiar y compartir diagramas',
  'Create your account': 'Crea tu cuenta',
  'Type the password you chose when you signed up. It shows that the sign-up was yours.':
    'Escribe la contraseña que elegiste al registrarte. Así se comprueba que el registro era tuyo.',
  'That is not the password you chose when you signed up. Try again.':
    'Esa no es la contraseña que elegiste al registrarte. Inténtalo de nuevo.',
  'Connect an app — Freagram': 'Conectar una app — Freagram',
  'Connected apps — Freagram': 'Apps conectadas — Freagram',
  'Freagram has an {*} server. Any AI that speaks MCP — claude.ai, ChatGPT, Claude Code, Cursor, VS Code and many others — can list, read, create, edit, render and share your diagrams: everything you can do here, as you.':
    'Freagram tiene un servidor {*}. Cualquier IA que hable MCP —claude.ai, ChatGPT, Claude Code, Cursor, VS Code y muchas más— puede listar, leer, crear, editar, renderizar y compartir tus diagramas: todo lo que puedes hacer aquí, en tu nombre.',
  'With an AI subscription: sign in, no key':
    'Con una suscripción de IA: inicia sesión, sin clave',
  'Have Claude (Pro, Max or Free) or ChatGPT? Add Freagram as a connector. Your AI app does the thinking on your own subscription; Freagram stores and draws. You approve the connection on Freagram once, and no API key is needed.':
    '¿Usas Claude (Pro, Max o Free) o ChatGPT? Añade Freagram como conector. Tu app de IA piensa con tu propia suscripción; Freagram guarda y dibuja. Apruebas la conexión en Freagram una vez y no hace falta ninguna clave de API.',
  'Claude (claude.ai, desktop and mobile)':
    'Claude (claude.ai, escritorio y móvil)',
  'In Claude, open Settings → Connectors and choose Add custom connector.':
    'En Claude, abre Configuración → Conectores y elige Añadir conector personalizado.',
  'Name it Freagram and paste the server address above. Leave the advanced OAuth settings empty.':
    'Llámalo Freagram y pega la dirección del servidor de arriba. Deja vacía la configuración avanzada de OAuth.',
  'Select Add, then Connect: Claude sends you here to approve, and back.':
    'Selecciona Añadir y luego Conectar: Claude te envía aquí para aprobar, y de vuelta.',
  'In a chat, turn Freagram on in the + menu, under Connectors.':
    'En un chat, activa Freagram en el menú +, en Conectores.',
  'Works on every Claude plan (the Free plan allows one custom connector). On Team and Enterprise plans an owner adds it once, in Organization settings → Connectors. A connector added on claude.ai appears in the desktop and mobile apps too.':
    'Funciona en todos los planes de Claude (el plan Free permite un conector personalizado). En los planes Team y Enterprise, un propietario lo añade una vez en Configuración de la organización → Conectores. Un conector añadido en claude.ai aparece también en las apps de escritorio y móvil.',
  'On chatgpt.com, open Settings → Apps. If your plan asks for it, turn on Developer mode under Advanced settings.':
    'En chatgpt.com, abre Configuración → Apps. Si tu plan lo pide, activa el modo desarrollador en Configuración avanzada.',
  'Create an app: name it Freagram, paste the server address above, and choose OAuth as the authentication.':
    'Crea una app: llámala Freagram, pega la dirección del servidor de arriba y elige OAuth como autenticación.',
  'ChatGPT sends you here to approve the connection. Then pick Freagram from the tools of a chat.':
    'ChatGPT te envía aquí para aprobar la conexión. Después, elige Freagram entre las herramientas de un chat.',
  'Which ChatGPT plans may add their own MCP apps, and where the setting is, changes from time to time: see OpenAI’s help on developer mode if the steps differ.':
    'Qué planes de ChatGPT pueden añadir sus propias apps MCP, y dónde está el ajuste, cambia de vez en cuando: consulta la ayuda de OpenAI sobre el modo desarrollador si los pasos son distintos.',
  'Then try the {*} prompt: paste any text, and your AI draws it 3–4 different ways for you to choose from. Claude Code and VS Code can connect this way too: add the server address without a key, and they open the browser to sign in.':
    'Después prueba el prompt {*}: pega cualquier texto y tu IA lo dibuja de 3 o 4 maneras distintas para que elijas. Claude Code y VS Code también pueden conectarse así: añade la dirección del servidor sin clave y abrirán el navegador para iniciar sesión.',
  'Connected apps': 'Apps conectadas',
  'With an API key: Claude Code, Cursor, VS Code and scripts':
    'Con una clave de API: Claude Code, Cursor, VS Code y scripts',
  'Streamable HTTP. It takes an API key in the {*} header (the same key the REST API takes), or an OAuth sign-in for apps that connect that way.':
    'Streamable HTTP. Acepta una clave de API en la cabecera {*} (la misma clave que acepta la API REST), o un inicio de sesión OAuth para las apps que se conectan así.',
  Prompts: 'Prompts',
  'Open the file from Claude Desktop’s Settings → Developer → Edit Config, and restart Claude Desktop afterwards. Simpler: add Freagram as a connector with a sign-in (above); no key or Node.js needed.':
    'Abre el archivo desde Configuración → Desarrollador → Editar configuración de Claude Desktop y reinicia Claude Desktop después. Más sencillo: añade Freagram como conector con inicio de sesión (arriba); sin clave ni Node.js.',
  'Connect {app} to Freagram?': '¿Conectar {app} a Freagram?',
  '{app} will be able to work with your diagrams through Freagram’s MCP server, as you. Your AI does the thinking; Freagram only stores and draws.':
    '{app} podrá trabajar con tus diagramas a través del servidor MCP de Freagram, en tu nombre. Tu IA piensa; Freagram solo guarda y dibuja.',
  'Signed in as': 'Sesión iniciada como',
  'Your answer goes to': 'Tu respuesta va a',
  'Freagram has not checked this app: anyone can call an app anything. Only connect it if you started connecting {app} yourself, just now, and you trust {host}.':
    'Freagram no ha verificado esta app: cualquiera puede ponerle a una app el nombre que quiera. Conéctala solo si acabas de empezar tú mismo a conectar {app} y confías en {host}.',
  'What {app} may do': 'Qué puede hacer {app}',
  'You can disconnect it at any time in':
    'Puedes desconectarla cuando quieras en',
  'Settings → Connected apps': 'Configuración → Apps conectadas',
  'This request cannot be used': 'Esta solicitud no se puede usar',
  'Nothing was connected. Go back to the app and connect Freagram again.':
    'No se ha conectado nada. Vuelve a la app y conecta Freagram de nuevo.',
  'Go to my diagrams': 'Ir a mis diagramas',
  'Going back to the app': 'Volviendo a la app',
  Loading: 'Cargando',
  'Freagram does not know this app, or could not read what it says about itself.':
    'Freagram no conoce esta app, o no ha podido leer lo que dice de sí misma.',
  'The app sent an incomplete or incorrect connection request.':
    'La app ha enviado una solicitud de conexión incompleta o incorrecta.',
  'Choose at least one thing the app may do.':
    'Elige al menos una cosa que pueda hacer la app.',
  'This connection request cannot be used. Start again from the app.':
    'Esta solicitud de conexión no se puede usar. Empieza de nuevo desde la app.',
  'AI apps you connected by signing in, such as claude.ai or ChatGPT. They work with your diagrams through the MCP server, as you, until you disconnect them.':
    'Apps de IA que conectaste iniciando sesión, como claude.ai o ChatGPT. Trabajan con tus diagramas a través del servidor MCP, en tu nombre, hasta que las desconectes.',
  'Loading your connected apps': 'Cargando tus apps conectadas',
  'Could not load your connected apps.':
    'No se han podido cargar tus apps conectadas.',
  'No apps connected.': 'No hay apps conectadas.',
  'connected {when}': 'conectada {when}',
  'Disconnect {name}': 'Desconectar {name}',
  'Disconnect “{name}”?': '¿Desconectar «{name}»?',
  'The app loses access to your diagrams at once. To use it with Freagram again, connect it again from the app.':
    'La app pierde el acceso a tus diagramas al instante. Para volver a usarla con Freagram, conéctala de nuevo desde la app.',
  'App disconnected': 'App desconectada',
  'Could not disconnect the app.': 'No se ha podido desconectar la app.',
  'Draw a text as 3–4 different kinds of diagram, then keep the one you pick.':
    'Dibuja un texto como 3 o 4 tipos de diagrama distintos y quédate con el que elijas.',
  'Mind map': 'Mapa mental',
  'Best fit': 'El más adecuado',
  'From your text': 'Desde tu texto',
  'Paste text or a picture, and pick from diagrams the assistant draws of it.':
    'Pega un texto o una imagen y elige entre los diagramas que el asistente dibuja.',
  'Diagram from your text': 'Diagrama a partir de tu texto',
  'Paste notes or an article, add a picture of a whiteboard or a sketch, or say what to draw, such as “an ER diagram of a library’s loans”. The assistant draws it in several ways, and you pick the one that says it best.':
    'Pega notas o un artículo, añade una foto de una pizarra o un boceto, o di qué dibujar, como «un diagrama ER de los préstamos de una biblioteca». El asistente lo dibuja de varias formas y tú eliges la que mejor lo explica.',
  'Pick the drawing that says it best.':
    'Elige el dibujo que mejor lo explica.',
  'Your text': 'Tu texto',
  'Paste or write your text here': 'Pega o escribe tu texto aquí',
  '{count} of {max} characters': '{count} de {max} caracteres',
  'Add a key in Settings': 'Añadir una clave en Ajustes',
  'Uses your own {provider} key. Freagram never sees your text.':
    'Usa tu propia clave de {provider}. Freagram nunca ve tu texto.',
  'Draw it': 'Dibujarlo',
  'Use the {kind}': 'Usar: {kind}',
  'Change the text': 'Cambiar el texto',
  'Draw again': 'Dibujar de nuevo',
  'The picture to draw from': 'La imagen que se va a dibujar',
  'Remove the picture': 'Quitar la imagen',
  'Use another picture': 'Usar otra imagen',
  'Add a picture': 'Añadir una imagen',
  'or paste or drop one into the text box':
    'o pégala o suéltala en el cuadro de texto',
  'That file is not a picture.': 'Ese archivo no es una imagen.',
  'That picture is too large. Use one under 25 MB.':
    'Esa imagen es demasiado grande. Usa una de menos de 25 MB.',
  'That picture could not be read. Try another one.':
    'No se pudo leer esa imagen. Prueba con otra.',
  'Diagram from a picture': 'Diagrama a partir de una imagen',
  'The model “{model}” cannot read pictures. In Settings, choose a model from {provider} that can.':
    'El modelo «{model}» no puede leer imágenes. En Ajustes, elige un modelo de {provider} que sí pueda.',
  'Not a fit for this picture': 'No encaja con esta imagen',
  'Not a fit for this text': 'No encaja con este texto',
  'This one could not be drawn. Try drawing again.':
    'Este no se pudo dibujar. Prueba a dibujar de nuevo.',
  'Parts of the diagram': 'Partes del diagrama',
  Parts: 'Partes',
  'Whole diagram': 'Diagrama completo',
  '{nodes} nodes, {lines} lines to other parts':
    '{nodes} nodos, {lines} líneas hacia otras partes',
  'Show the part': 'Mostrar la parte',
  'In the diagram': 'En el diagrama',
  'On its own': 'Por separado',
  'This part cannot be drawn on its own.':
    'Esta parte no se puede dibujar por separado.',
  '{n} parts': '{n} partes',
  'Can comment': 'Puede comentar',
  '@ to mention · Ctrl/⌘ + Enter to send':
    '@ para mencionar · Ctrl/⌘ + Intro para enviar',
  'Comment {n}, {replies} replies': 'Comentario {n}, {replies} respuestas',
  'Comment {n}': 'Comentario {n}',
  Participant: 'Participante',
  Note: 'Nota',
  Comments: 'Comentarios',
  'Close comments': 'Cerrar comentarios',
  'Which comments': 'Qué comentarios',
  Resolved: 'Resueltos',
  New: 'Nuevo',
  'Click a box, arrow or participant in the drawing to comment on it.':
    'Haz clic en un cuadro, una flecha o un participante del dibujo para comentarlo.',
  'On the whole diagram': 'Sobre todo el diagrama',
  'On {what}': 'Sobre {what}',
  'New comment': 'Nuevo comentario',
  'Write a comment': 'Escribe un comentario',
  Comment: 'Comentar',
  'Loading comments': 'Cargando comentarios',
  'Could not load the comments.': 'No se pudieron cargar los comentarios.',
  'No resolved comments.': 'No hay comentarios resueltos.',
  'No comments yet. Select a box or arrow and choose New, or comment on the whole diagram.':
    'Aún no hay comentarios. Selecciona un cuadro o una flecha y elige Nuevo, o comenta todo el diagrama.',
  'No comments yet.': 'Aún no hay comentarios.',
  'Show comment {n} on the drawing': 'Mostrar el comentario {n} en el dibujo',
  'This part is no longer in the drawing.':
    'Esta parte ya no está en el dibujo.',
  'No longer in the drawing': 'Ya no está en el dibujo',
  'The whole diagram': 'Todo el diagrama',
  'Deleted account': 'Cuenta eliminada',
  '(edited)': '(editado)',
  'Change comment': 'Cambiar comentario',
  'Remove the whole thread': 'Quitar todo el hilo',
  'Remove comment': 'Quitar comentario',
  Save: 'Guardar',
  'Resolved by {name}': 'Resuelto por {name}',
  Reply: 'Responder',
  'Open again': 'Reabrir',
  Resolve: 'Resolver',
  'Remove this thread?': '¿Quitar este hilo?',
  'Remove this comment?': '¿Quitar este comentario?',
  'The comment and all its replies are removed for everyone.':
    'El comentario y todas sus respuestas se quitan para todos.',
  'The comment is removed for everyone.': 'El comentario se quita para todos.',
  'That comment is no longer there.': 'Ese comentario ya no existe.',
  'Resolved. It is under “Resolved” now.':
    'Resuelto. Ahora está en «Resueltos».',
  'Opened again.': 'Reabierto.',
  'Could not save the comment. Try again.':
    'No se pudo guardar el comentario. Inténtalo de nuevo.',
  'Comments, {n} open': 'Comentarios, {n} abiertos',
  '{name} can now comment on this diagram':
    '{name} ya puede comentar este diagrama',
  'Link created. Signed-in people who have it can edit.':
    'Enlace creado. Quienes lo tengan y hayan iniciado sesión pueden editar.',
  'Link created. Signed-in people who have it can comment.':
    'Enlace creado. Quienes lo tengan y hayan iniciado sesión pueden comentar.',
  'Link created. Anyone who has it can view.':
    'Enlace creado. Cualquiera que lo tenga puede verlo.',
  'Comment on this diagram': 'Comentar este diagrama',
  'Shared for comments': 'Compartido para comentar',
  'Sign in to comment': 'Inicia sesión para comentar',
  'Read the comments on a diagram, open and resolved.':
    'Lee los comentarios de un diagrama, abiertos y resueltos.',
  'Comment on a diagram or a part of it, or reply to a comment.':
    'Comenta un diagrama o una parte de él, o responde a un comentario.',
  'Mark a comment thread as resolved, or open it again.':
    'Marca un hilo de comentarios como resuelto, o reábrelo.',
  'New entity': 'Nueva entidad',
  'Added an entity': 'Entidad añadida',
  'relates to': 'se relaciona con',
  'Added a relationship': 'Relación añadida',
  'Add entity': 'Añadir entidad',
  'Add an entity': 'Añadir una entidad',
  'Add a related entity': 'Añadir una entidad relacionada',
  'Add an entity related to this one':
    'Añadir una entidad relacionada con esta',
  'Relate to… (or drag from a handle on the entity)':
    'Relacionar con… (o arrastra desde un tirador de la entidad)',
  'At the start': 'Al inicio',
  'At the end': 'Al final',
  'Exactly one': 'Exactamente uno',
  'Zero or one': 'Cero o uno',
  'One or more': 'Uno o más',
  'Zero or more': 'Cero o más',
  'Solid line (identifying)': 'Línea continua (identificadora)',
  'Dashed line (non-identifying)': 'Línea discontinua (no identificadora)',
  'Entity “{text}”': 'Entidad «{text}»',
  'Relationship “{text}” between “{from}” and “{to}”':
    'Relación «{text}» entre «{from}» y «{to}»',
  'ER diagrams have no groups to edit here.':
    'Los diagramas ER no tienen grupos que editar aquí.',
  'That cannot be done to this part of an ER diagram.':
    'Eso no se puede hacer con esta parte de un diagrama ER.',
  'That entity is no longer in the diagram.':
    'Esa entidad ya no está en el diagrama.',
  'An entity needs a name.': 'Una entidad necesita un nombre.',
  'That relationship is no longer in the diagram.':
    'Esa relación ya no está en el diagrama.',
  'There is no such line.': 'No existe esa línea.',
  'There is no such end.': 'No existe ese extremo.',
  'Added an attribute': 'Atributo añadido',
  'Add attribute': 'Añadir atributo',
  'Add an attribute to this entity': 'Añadir un atributo a esta entidad',
  'Attribute “{text}” of “{entity}”': 'Atributo «{text}» de «{entity}»',
  'That attribute is no longer in the diagram.':
    'Ese atributo ya no está en el diagrama.',
  'Write an attribute as a type and a name, such as “string email”, then any keys (PK, FK, UK) and a comment in quotes.':
    'Escribe un atributo como un tipo y un nombre, por ejemplo «string email», seguidos de las claves (PK, FK, UK) y de un comentario entre comillas.',
  Attribute: 'Atributo',
  Classic: 'Clásico',
};
