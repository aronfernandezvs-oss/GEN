(() => {
  const byId = id => document.getElementById(id);
  const base = globalThis.radarBase;
  const dateFormat = new Intl.DateTimeFormat("es-BO", {dateStyle:"medium", timeZone:"America/La_Paz"});
  const dateTime = new Intl.DateTimeFormat("es-BO", {dateStyle:"medium", timeStyle:"short", timeZone:"America/La_Paz"});
  const localDate = new Intl.DateTimeFormat("sv-SE", {timeZone:"America/La_Paz"});
  const today = () => localDate.format(new Date());
  const fold = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const matches = (query, fields) => {
    const haystack = fold(fields.join(" "));
    return fold(query.trim()).split(/\s+/).every(word => haystack.includes(word));
  };
  const safeUrl = value => {
    try { const u = new URL(value); return u.protocol === "https:" ? u.href : null; } catch { return null; }
  };
  const restricted = new Set(`
    unsdg-ods-accion-gubernamental kas-partidos-conectados-diplomado-2027
    aecid-ram-salud-humana-2027 filac-beca-diplomado-contaminacion-2027
    gamlp-talento-joven-practicas gamea-convenios-practicas-2026 gams-usfx-derecho-practicas-2026
    japon-apc-bolivia ventana-unitas-fpp ned-sociedad-civil-enero-2027 tinker-subvenciones-institucionales-2027
    iki-fondos-clima-biodiversidad-2027 tinker-gobernanza-educacion-2027 giz-agrobol-mercados-carbono-10071071
    tarija-ucb-verano agora-33796 agora-42268 agora-39758 fmi-gfsx-2027 unitar-ciudades-resilientes-2026
    omc-introduccion-comercio-internacional global-citizen-cisco-liderazgo-juvenil-2027
    hawkwatch-rapaces-2026 salsa-whitten-investigacion-bolivia-2027 ops-fiscalizacion-ensayos-clinicos
    colgate-educacion-continua-odontologia jci-andina-lapaz global-citizen-cisco-youth-leadership-award-2027
  `.trim().split(/\s+/));
  function publicAccess(item) {
    const url = safeUrl(item.url);
    const requirements = fold([item.requisito,item.elegibilidad].join(" "));
    if (!url || /acceso sin verificar|requiere ser miembro|(?:requiere|exige) membresia|solo por invitacion|convenio vigente|aval institucional obligatorio|integrar activamente un partido|exclusiva para empresas/.test(requirements)) return false;
    if (/(?:acceso|registro) publico verificado\.$/.test(fold(item.requisito).trim())) return true;
    return !restricted.has(item.id) && globalThis.radarAccesos?.has(url);
  }
  let tracked = {};
  try { tracked = JSON.parse(localStorage.getItem("rumbo-civico-seguimiento")) || {}; } catch {}
  let items = base.oportunidades;
  let category = "Todas";
  let search = "";
  let onlySaved = false;
  let onlyTop = false;
  const searchBox = byId("buscar");
  let searchTimer;
  searchBox.addEventListener("input", () => {
    clearTimeout(searchTimer);
    search = searchBox.value.trim();
    searchTimer = setTimeout(draw,140);
  });

  function politicalFocus(item) {
    const subject = fold([item.titulo,...(item.temas || [])].join(" "));
    if (item.tipo === "Evento" && /negociacion comercial entre/.test(subject)) return "Diplomacia y gobierno";
    if (/electoral|elecciones|partidos politicos|campanas? politicas?|comunicacion politica|marketing politico|opinion publica/.test(subject)) return "Comunicación y elecciones";
    if (/oratoria|hablar en publico|debate|argumentacion|negociacion|mediacion de conflictos/.test(subject) && !/ventas|comercial|proveedores/.test(subject)) return "Oratoria y negociación";
    if (/liderazgo (politico|publico|civico|democratico|comunitario)|ciencias? politicas?|dialogo politico|democraci|parlament|legislativ|politica comparada|cambio politico/.test(subject)) return "Liderazgo y democracia";
    if (/participacion (ciudadana|politica|civica|juvenil)|incidencia (politica|publica|ciudadana)|accion ciudadana|organizacion comunitaria|activismo civico|gobierno abierto/.test(subject)) return "Participación e incidencia";
    if (/diplomacia|relaciones internacionales|asuntos internacionales|gobernanza (digital|europea)|politica internacional/.test(subject)) return "Diplomacia y gobierno";
    return "";
  }
  function inProfileArea(item) {
    if (/empresa consultora|exclusiva para empresas|solo personas juridicas|consultoria empresarial/.test(fold([item.requisito,item.razon].join(" ")))) return false;
    if (politicalFocus(item)) return true;
    const description = fold([item.titulo,...(item.temas || []),item.razon,item.requisito].join(" "));
    if (/banca comunal|capacitacion a adultos|capacit[ar]+ a mujeres|educacion financiera comunitaria/.test(description)) return true;
    if (/\b(encuestador\w*|encuestas|incidencia politica|analisis de datos|rendicion de cuentas|asuntos legislativos|investigacion de campo|gestion de proyectos sociales)\b/.test(description)) return true;
    return /ciencia[s]? politica[s]?|politicas publicas|gestion publica|administracion publica|servicio publico|asuntos publicos|gestion (?:municipal|legislativa|parlamentaria)|gobernanza|gobierno abierto|gobiernos? (?:subnacionales|locales)|democraci|participacion (?:ciudadana|politica|juvenil|civica)|diplomacia|relaciones internacionales|marketing politico|comunicacion politic|transparencia|derechos humanos|cooperacion (?:internacional|regional|sur sur)|monitoreo|seguimiento y evaluacion|investigacion social|ciencias sociales|liderazgo (?:juvenil|civico|democratico|publico)/.test(description);
  }

  const trackingStates = ["Por revisar","Preparando documentos","Ya postulé"];
  let lastRenderKey = "";
  let revisionStamp = null;
  let availabilityTimer;
  function element(tag, label, className) {
    const node = document.createElement(tag);
    if (label) node.textContent = label;
    if (className) node.className = className;
    return node;
  }
  function link(label, url) {
    const node = element("a", label);
    node.href = url;
    node.target = "_blank";
    node.rel = "noopener noreferrer";
    return node;
  }
  function deadline(item) {
    if (!item.cierre) return Infinity;
    return Math.round((Date.parse(item.cierre) - Date.parse(today())) / 86400000);
  }
  function status(item) {
    if (item.estado === "Cerrada" || (item.cierreExacto ? Date.parse(item.cierreExacto) <= Date.now() : deadline(item) < 0)) return "Cerrada";
    if (item.apertura && item.apertura > today()) return "Próxima";
    if (item.estado === "Próxima" && item.apertura) return "Abierta";
    return item.estado;
  }
  // Solo se muestra lo que ya recibe postulaciones; lo próximo aparece solo cuando abre.
  function isOpen(item) {
    return ["Abierta","Permanente"].includes(status(item));
  }
  function paidWork(item) {
    if (!["Empleo","Pasantía","Consultoría"].includes(item.tipo)) return false;
    const pay = fold(termsFor(item).pay);
    return !/sin (?:salario|pago|sueldo|remuneracion)|no remunerad|ad honorem|no se (?:indica|confirma)|por confirmar/.test(pay) &&
      /\b(?:(?:bs\.?|usd|eur|chf)\s*\d|remunerad[oa]s?\b|pago por|sueldo base|salario base|estipendio mensual)/.test(pay);
  }
  function profileBonus(item) {
    if (!onlyTop) return 0;
    if (!["Empleo","Consultoría","Pasantía"].includes(item.tipo)) return 0;
    const graduate = applicantProfileMatch(item,"egresado");
    const degree = !graduate && (applicantProfileMatch(item,"titulado") ||
      /\b(?:titulo en|titulad[oa]s? en|maestria en)\b/.test(fold(item.requisito)));
    if (degree && currentApplicantProfile !== "titulado") return -30;
    return (graduate ? 25 : 0) + (paidWork(item) ? 45 : 0) + (graduate && departmentsFor(item).includes("la-paz") ? 35 : 0) +
      (departmentsFor(item).includes("la-paz") || modalityFor(item) === "virtual" ? 10 : 0);
  }
  function score(item) {
    const days = deadline(item);
    const current = status(item);
    const interests = fold([item.titulo,...(item.temas || []),item.razon].join(" "));
    const profileMatch = /ciencia[s]? politica[s]?|politicas publicas|gestion publica|monitoreo|seguimiento y evaluacion|cooperacion internacional|marketing politico/.test(interests);
    const publicInterest = /liderazgo|gestion publica|politicas publicas|democracia|transparencia|derechos|cooperacion|participacion|incidencia|servicio publico|gobernanza|desarrollo comunitario/.test(interests);
    const publicEmployer = Object.hasOwn(employerLabels,item.empleador) && ["municipal","nacional","departamental"].includes(item.empleador);
    const dateWeight = current === "Abierta" && days <= 14 ? (days <= 3 ? 18 : days <= 7 ? 12 : 6) : 0;
    const laPaz = !Object.hasOwn(departmentNames,currentLocation) && departmentsFor(item).includes("la-paz");
    return (item.afinidad || 0) * 8 + (profileMatch ? 25 : 0) + (publicInterest ? 20 : 0) + (publicInterest && publicEmployer ? 15 : 0) + dateWeight +
      (current === "Abierta" ? 20 : current === "Permanente" ? 13 : current === "Próxima" ? 4 : 0) +
      (item.tipo === "Curso" && item.costo === "Gratuito" ? 8 : 0) + (laPaz ? 17 : 0) + profileBonus(item);
  }

  function persistTracked() {
    try { localStorage.setItem("rumbo-civico-seguimiento", JSON.stringify(tracked)); } catch {}
  }
  function setTracked(item, value, action) {
    if (value) tracked[item.id] = {...tracked[item.id],estado:value,item};
    else delete tracked[item.id];
    persistTracked();
    draw();
    if (onlySaved && !Object.keys(tracked).length) return;
    const updatedCard = byId("oportunidad-" + item.id);
    (updatedCard?.querySelector('[data-action="' + action + '"]') || byId("panel-titulo")).focus({preventScroll:true});
  }
  function meaningful(value) {
    return value && !/^(por confirmar|no declarado|no publicado|no informad[ao]|a consultar)$/i.test(value) ? value : "";
  }

  function modalityFor(item) {
    const text = fold(item.modalidad || item.lugar);
    if (/hibrid|semipresencial|presencial.*(?:virtual|remot)|(?:virtual|remot).*presencial/.test(text)) return "hibrida";
    if (/virtual|remot|en linea|a distancia|online/.test(text)) return "virtual";
    return /presencial/.test(text) ? "presencial" : "";
  }

  const modalityNames = {presencial:"Presencial",virtual:"Virtual",hibrida:"Híbrida"};
  const selectedModalities = new Set();
  function eligibilityFor(item) {
    if (meaningful(item.elegibilidad)) return item.elegibilidad;
    if (meaningful(item.desde)) return "Admite postulaciones desde " + item.desde;
    if (isNational(item)) return "Pueden postular desde cualquier departamento de Bolivia";
    if (/nacionalidad boliviana|residentes en bolivia|postular desde bolivia|postulantes bolivian/.test(fold(item.requisito))) return "La convocatoria admite postulaciones desde Bolivia";
    if (modalityFor(item) === "virtual" && /\bdesde bolivia\b/.test(fold(item.lugar))) return "Accesible desde Bolivia";
    return "";
  }

  function hasApplicationDeadline(item) {
    return Boolean(item.cierre && !item.fechaTipo && item.tipo !== "Evento");
  }

  function deadlineOrder(item) {
    return item.cierreExacto ? Date.parse(item.cierreExacto) :
      item.cierre ? Date.parse(item.cierre + "T23:59:59-04:00") : Infinity;
  }

  function refreshAvailability() {
    clearTimeout(availabilityTimer);
    const now = Date.now();
    const midnight = Date.parse(today() + "T00:00:00-04:00") + 86400000;
    let nextChange = midnight;
    for (const item of items) {
      if (item.estado === "Cerrada") continue;
      const closes = deadlineOrder(item) + (item.cierreExacto ? 0 : 1000);
      if (closes > now && closes < nextChange) nextChange = closes;
    }
    availabilityTimer = setTimeout(refreshAvailability, Math.max(1,nextChange - Date.now()));

    const renderKey = JSON.stringify([revisionStamp,today(),items.map(status)]);
    if (lastRenderKey !== renderKey) {
      lastRenderKey = renderKey;
      draw();
    }
  }


  function workbench(item, record) {
    const box = element("section",null,"application-tracker");
    box.setAttribute("aria-label","Seguimiento de la postulación");

    const state = element("select");
    for (const name of trackingStates) state.append(element("option",name));
    state.value = record.estado === "Postulada" ? "Ya postulé" :
      trackingStates.includes(record.estado) ? record.estado : "Por revisar";
    state.onchange = () => {
      record.estado = state.value;
      record.item = item;
      persistTracked();
    };
    const stateLabel = element("label","Estado de mi postulación");
    stateLabel.append(state);

    const note = element("textarea");
    note.rows = 2;
    note.maxLength = 1000;
    note.value = record.nota || "";
    note.placeholder = "Ej. Pedir la carta a la universidad";
    note.oninput = () => {
      record.nota = note.value;
      record.item = item;
      persistTracked();
    };
    const noteLabel = element("label","Documentos pendientes o notas");
    noteLabel.append(note);
    box.append(stateLabel,noteLabel);

    if (hasApplicationDeadline(item) && ["Abierta","Próxima"].includes(status(item))) {
      const days = element("select");
      for (const [value,label] of [["1","1 día antes"],["2","2 días antes"],["7","7 días antes"]]) {
        const option = element("option",label);
        option.value = value;
        days.append(option);
      }
      days.value = record.aviso || "1";
      days.onchange = () => { record.aviso = days.value; persistTracked(); };
      const interval = element("label","Recordarme");
      interval.append(days);
      const download = element("button","Descargar para mi calendario");
      download.type = "button";
      download.onclick = () => downloadReminder(item,Number(days.value));
      const controls = element("div",null,"reminder-controls");
      controls.append(interval,download);
      box.append(controls,element("p","Importa el archivo .ics en tu calendario para activar el aviso.","tracker-help"));
    }
    return box;
  }

  function downloadReminder(item, days) {
    const escape = value => String(value).replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");
    const stamp = date => new Date(date).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
    const now = Date.now();
    const closesAt = deadlineOrder(item);
    const notification = Math.min(closesAt - 60000,Math.max(now + 1000,
      Date.parse(item.cierre + "T09:00:00-04:00") - days * 86400000));
    const upcoming = notification > now;
    const lines = [
      "BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Rumbo Civico//Convocatorias//ES","BEGIN:VEVENT",
      "UID:" + item.id + "@rumbo-civico","DTSTAMP:" + stamp(now),
      item.cierreExacto ? "DTSTART:" + stamp(closesAt) : "DTSTART;VALUE=DATE:" + item.cierre.replace(/-/g,""),
      "SUMMARY:" + escape("Cierre · " + item.titulo),
      "DESCRIPTION:" + escape(item.organizacion + "\n" + item.url),
      ...(upcoming ? ["BEGIN:VALARM","TRIGGER;VALUE=DATE-TIME:" + stamp(notification),
        "ACTION:DISPLAY","DESCRIPTION:" + escape("Revisar " + item.titulo),"END:VALARM"] : []),
      "END:VEVENT","END:VCALENDAR",""
    ];
    const target = URL.createObjectURL(new Blob([lines.join("\r\n")],{type:"text/calendar;charset=utf-8"}));
    const download = element("a");
    download.href = target;
    download.download = item.id + ".ics";
    download.click();
    setTimeout(() => URL.revokeObjectURL(target),1000);
  }

  function freeCourse(item) {
    return item.tipo === "Curso" && /^(gratuit[ao]|gratis|sin costo)\b/i.test(termsFor(item).fee);
  }
  function termsFor(item) {
    const labor = ["Empleo","Consultoría","Pasantía","Voluntariado"].includes(item.tipo);
    const legacy = meaningful(item.costo);
    const legacyPay = labor && !/por confirmar|no informad|a consultar/i.test(legacy) && /remunerad|remuneraci[oó]n|estipendio|bono|salario|sueldo|honorarios/i.test(legacy) ? legacy : "";
    const pay = meaningful(item.remuneracion) || legacyPay;
    const coverage = meaningful(item.cobertura) || (item.tipo === "Beca" && /beca|financia/i.test(legacy) ? legacy : "");
    const fee = meaningful(item.inscripcion) || (labor || item.tipo === "Beca" && coverage === legacy ? "" : legacy);
    return {labor,pay,coverage,fee};
  }


  const topics = {
    derecho:["Derecho, política y gestión pública",/derecho|juridic|abogad|regulacion|legal|gestion (?:publica|municipal)|politicas publicas|democracia|gobernanza|transparencia|asuntos publicos|diplomacia/],
    medioambiente:["Medio ambiente",/medio ambiente|ambiental|ecolog|biodivers|sostenib|cambio clim|gestion de riesgos|resilien|reciclaje|residuos solidos|recursos hidric|conservacion|transicion energetica/],
    salud:["Salud, medicina, enfermería y nutrición",/medic|enfermer|nutri|fisioter|salud|radiolog|salubr|hospital|optometr|farmac|odont|dental|bioquim/],
    sociales:["Ciencias sociales y comunicación",/ciencias sociales|trabajo social|inclusion social|proteccion social|investigacion social|comunicac|periodis|sociolog|antropolog|desarrollo comunitario|cooperacion internacional|incidencia|relaciones internacionales|gestion cultural/],
    economicas:["Economía, administración y finanzas",/econom|administr|contab|financ|comerci|ventas|banca|tesorer|recursos humanos|talento humano|negocios|marketing|cobranz|presupuesto|auditor/],
    humanidades:["Humanidades y educación",/educaci|docen|pedagog|psicolog|linguist|traduc|bibliotec|histor|filosof|literatura|idioma|turismo/],
    agronomia:["Agronomía, alimentos y desarrollo rural",/agrono|agricol|agropec|agroaliment|veterin|ganader|alimento|forestal|gestion rural/],
    arquitectura:["Arquitectura, artes, diseño y urbanismo",/arquitect|urbanism|diseno graf|disenador|artes visu|arte joven|arte contemporaneo|artistic|ilustra|fotogra|audiovisual|paisaj/],
    farmaceuticas:["Farmacia, bioquímica y biotecnología",/farmac|bioquim|biotec|laboratorio clin/],
    geologia:["Geología, geografía y recursos naturales",/geologi|geogra|geotec|mineri|mineral|topograf|cartograf|recursos natural|petrol/],
    puras:["Ciencias puras, naturales y datos",/matemat|estadist|ciencia de datos|analitica de datos|analisis de datos|fisica|biolog|quimica|ecolog|biodivers|investigacion cientif/],
    ingenieria:["Ingeniería e industria",/ingenieri[ao](?! comercial| financiera| de negocios)|industrial|ingenieria civil|automatiza|proyectista|energia|construccion|obras civiles/],
    odontologia:["Odontología",/odont|dental|estomatol/],
    tecnologia:["Tecnología e informática",/tecnolo|informat|sistemas informaticos|soporte tecnico|programac|software|desarrollador|cibersegur|inteligencia artificial|telecomunicac|transformacion digital/]
  };
  const groupedTopics = {
    politica:"Liderazgo político y participación",
    derecho:"Gobierno, derecho y participación",
    salud:"Salud",
    medioambiente:"Medio ambiente y territorio",
    agronomia:"Agro, alimentos y desarrollo rural",
    sociales:"Sociedad y comunicación",
    economicas:"Economía y administración",
    humanidades:"Educación y humanidades",
    arquitectura:"Arte, diseño y urbanismo",
    puras:"Ciencias e investigación",
    ingenieria:"Ingeniería e industria",
    tecnologia:"Tecnología e informática"
  };
  const relatedTopics = {
    farmaceuticas:"salud",odontologia:"salud",geologia:"medioambiente"
  };
  const groupTopic = topic => Object.hasOwn(relatedTopics,topic) ? relatedTopics[topic] : topic;
  const selectedTopics = new Set();
  const workTypes = ["Empleo","Consultoría","Pasantía"];
  const employerLabels = {
    privada:"Empresa privada",nacional:"Gobierno nacional",municipal:"Gobierno municipal",departamental:"Gobierno departamental",
    universidad:"Universidad",organizacion:"Organización social",cooperacion:"Cooperación internacional",publica:"Empresa pública"
  };

  function isConsultancy(item) {
    return item.tipo === "Consultoría" || item.tipo === "Empleo" &&
      (/^consultori/.test(fold(item.titulo)) || (item.temas || []).some(topic => /^consultori/.test(fold(topic))));
  }

  function topicsFor(item) {
    const explicit = Array.isArray(item.areas) ? item.areas.filter(key => Object.hasOwn(topics,key)) : [];
    if (explicit.length) return explicit;
    const infer = value => Object.entries(topics).filter(([,topic]) => topic[1].test(value)).map(([key]) => key);
    const tagged = infer(fold([item.titulo,...(item.temas || [])].join(" ")));
    return tagged.length ? tagged : infer(fold(item.razon));
  }

  function areaGroupsFor(item) {
    const groups = new Set(topicsFor(item).map(groupTopic));
    if (politicalFocus(item)) groups.add("politica");
    return [...groups];
  }

  function employerFor(item) {
    if (Object.hasOwn(employerLabels,item.empleador)) return employerLabels[item.empleador];
    const name = fold(item.organizacion);
    if (/alcaldia|gobierno autonomo municipal|concejo municipal/.test(name)) return employerLabels.municipal;
    if (/gobernacion|servicio departamental|sedes/.test(name)) return employerLabels.departamental;
    if (/ministerio|contraloria|defensoria del pueblo|banco central de bolivia/.test(name)) return employerLabels.nacional;
    if (/universidad/.test(name)) return employerLabels.universidad;
    if (/ypfb|boliviana de aviacion/.test(name)) return employerLabels.publica;
    if (/fundacion|asociacion/.test(name)) return employerLabels.organizacion;
    return "";
  }

  function addFact(facts,label,value,highlight) {
    if (!value) return;
    const line = element("div",null,highlight);
    line.append(element("dt",label),element("dd",value));
    facts.append(line);
  }

  const callImages = {
    "bid-participacion":"https://knowledge.iadb.org/sites/default/files/2026-11/bid_cursos_de_divulgacion_a_participacion_significativa_diseno_de_procesos_participativos_efectivos.jpg",
    "ventana-clacso-racismo":"https://www.clacso.org/wp-content/uploads/2026/10/Congreso-Nucleo2027-1170x720-1.webp",
    "ydl-bolivia-freedom-250-2026":"https://cba.ucb.edu.bo/wp-content/uploads/2026/12/Postula-a-las-Becas-YDL-Fellows-2026%E2%80%932027.avif",
    "oei-construyendo-democracia-2027":"https://oei.int/wp-content/uploads/2026/11/jovenesddhh-horizontal-1-1.png",
    "fao-suelo-tierra-clima":"https://elearning.fao.org/pluginfile.php/528924/course/overviewfiles/header_course_1.jpg?forcedownload=1",
    "ucb-sucre-docencia-sistemas-2027":"https://ucb.edu.bo/sucre/wp-content/uploads/2026/11/CONVOCATORIA-DOCENTE-3.png",
    "unssc-participacion-segura-2026":"https://www.unssc.org/sites/default/files/commerce_product/course/field_hero_image/2025-12/ACT-002223_1.jpg"
  };
  const institutionImages = [
    [/\bpro mujer\b/,"https://promujer.org/wp-content/uploads/2021/12/cropped-logo512-192x192.webp"],
    [/\becofuturo\b/,"https://www.bancoecofuturo.com.bo/img/favicon.ico"],
    [/\bmercantil santa cruz\b/,"https://www.bmsc.com.bo/favicon.ico"],
    [/\bcontraloria general del estado\b/,"https://i0.wp.com/www.contraloria.gob.bo/wp-content/uploads/2024/01/cropped-IMAGOTIPO_CGE_VERTICAL-scaled-1.jpg?fit=192%2C192&ssl=1"],
    [/\bescuela de gestion publica plurinacional\b|\begpp\b/,"https://egpp.gob.bo/wp-content/uploads/2026/06/cropped-icono2026-192x192.png"],
    [/\bclacso\b/,"https://www.clacso.org/wp-content/uploads/2025/09/cropped-logo-clacso-512x512-1-192x192.png"],
    [/\bfao\b/,"https://elearning.fao.org/pluginfile.php/3/theme_mtfaoadvanced/allfavicon/1585675801/android-icon-192x192.png"],
    [/\buniversidad tecnica de oruro\b|\buto\b/,"https://www.uto.edu.bo/wp-content/uploads/2025/09/uto_big-3-300x300.png"],
    [/\bcampus france\b/,"https://www.bolivie.campusfrance.org/favicon.ico"],
    [/\boei\b|\borganizacion de estados iberoamericanos\b/,"https://oei.int/wp-content/uploads/2024/11/cropped-favicon-192x192.png"],
    [/\bbolivia sostenible\b|\bsustainable bolivia\b/,"https://sustainablebolivia.org/wp-content/uploads/2022/02/sbImageLogo.png"],
    [/\bcif[- ]oit\b|\bcentro internacional de formacion de la oit\b/,"https://www.itcilo.org/themes/custom/itcilo_theme/dist/images/brand-icons/apple-touch-icon.png"],
    [/\bunifranz\b|\buniversidad franz tamayo\b/,"https://unifranz.edu.bo/wp-content/uploads/2026/06/cropped-favicon-192x192.webp"],
    [/\bucb\b|\buniversidad catolica boliviana\b/,"https://www.ucb.edu.bo/wp-content/uploads/2024/12/cropped-UCB-Ereccion-Canonica_Escudo-01-copia-192x192.webp"],
    [/\bfriedrich ebert\b|\bfes bolivia\b/,"https://bolivia.fes.de/_assets/9cec337f7d9b8a112ff7bc4a21068e10/Icons/Favicons/apple-touch-icon.png?1791184718"],
    [/\bnational endowment for democracy\b|\bned\b/,"https://www.ned.org/wp-content/uploads/2021/05/cropped-ned-favicon-192x192.png"],
    [/\bpeace direct\b/,"https://www.peacedirect.org/content/uploads/2023/08/social-share-image.png"]
  ];

  function opportunityImage(item) {
    const sourceUrl = safeUrl(item.url);
    const source = sourceUrl ? new URL(sourceUrl) : null;
    if (source) source.hash = "";
    const exact = source ? globalThis.radarImages?.[source.href] : null;
    if (source) {
      for (const key of [...source.searchParams.keys()]) {
        if (/^(utm_.*|trk|fbclid|gclid)$/i.test(key)) source.searchParams.delete(key);
      }
    }
    const found = source ? globalThis.radarImages?.[source.href] : null;
    const poster = Object.hasOwn(callImages,item.id) ? callImages[item.id] : null;
    const institution = fold(item.organizacion);
    const logo = institutionImages.find(([name]) => name.test(institution))?.[1];
    const name = " " + institution.replace(/[^a-z0-9]+/g," ").trim() + " ";
    const institutionLogos = (globalThis.radarInstitutionImages ?? [])
      .filter(([org]) => name.includes(" " + org + " "))
      .sort(([first], [second]) => second.length - first.length)
      .map(([,url]) => ["logo",url]);
    const images = [["poster",poster],exact,found,...institutionLogos,["logo",logo]];
    const candidates = images.filter((entry,index) => entry?.[1] &&
      ["poster","logo"].includes(entry[0]) &&
      images.findIndex(other => other?.[1] === entry[1]) === index);
    const frame = element("div",null,"opportunity-media");
    const nameplate = element("span",item.organizacion,"opportunity-media-name");
    nameplate.setAttribute("aria-hidden","true");
    frame.append(nameplate);
    if (!candidates.length) return frame;
    const img = element("img");
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    let active;
    const tryNext = () => {
      active = candidates.shift();
      if (active) img.src = active[1];
      else img.remove();
    };
    img.addEventListener("error",tryNext);
    img.addEventListener("load",() => {
      frame.dataset.image = active[0];
      frame.classList.toggle("is-light-logo",active[0] === "logo" && /logo-madisa-blanco|logo-bg-light|letra%20blanca/i.test(active[1]));
      frame.classList.toggle("is-small-logo",active[0] === "logo" && img.naturalWidth <= 48);
    });
    frame.append(img);
    tryNext();
    return frame;
  }

  function card(item) {
    const node = element("article",null,"card opportunity-card");
    node.id = "oportunidad-" + item.id;
    node.dataset.type = isConsultancy(item) ? "Consultoría" : item.tipo;
    const cover = element("header",null,"opportunity-cover");
    const coverTitle = element("span",node.dataset.type,"cover-type");
    coverTitle.dataset.seccion = sectorOf(item);
    const body = element("div",null,"opportunity-body");
    const labels = element("div",null,"badges");
    const days = deadline(item);
    const state = status(item);
    const employer = employerFor(item);
    if (employer && workTypes.includes(item.tipo)) labels.append(element("span",employer,"tag local"));
    const urgent = state === "Abierta" && days >= 0 && days <= 7 && !item.fechaTipo;
    cover.append(coverTitle,element("span",urgent ? (days ? "Cierra en " + days + (days === 1 ? " día" : " días") : "Cierra hoy") : state,
      "tag cover-status" + (urgent ? " soon" : "")));
    if (Object.hasOwn(departmentNames,currentLocation) && departmentsFor(item).includes(currentLocation)) {
      labels.append(element("span",departmentNames[currentLocation],"tag local"));
    } else if (isNational(item)) {
      labels.append(element("span","Desde Bolivia","tag nacional"));
    }
    body.append(element("h3",item.titulo),element("p",item.organizacion,"org"));
    if (politicalFocus(item)) labels.append(element("span",politicalFocus(item),"tag highlight"));
    if (paidWork(item)) labels.append(element("span","Remunerado","tag highlight"));
    if (["Empleo","Pasantía","Consultoría"].includes(item.tipo) && applicantProfileMatch(item,"egresado"))
      labels.append(element("span","Acepta egresados","tag highlight"));
    if (freeCourse(item))
      labels.append(element("span",/certificado.*pago/i.test(termsFor(item).fee) ? "Acceso gratuito" : "Gratuito","tag highlight"));
    if (item.tipo === "Beca" && /^Postulación antes de concluir/.test(item.elegibilidad || ""))
      labels.append(element("span","Admite último año","tag highlight"));
    if (labels.childElementCount) body.append(labels);
    if (item.razon) body.append(element("p",item.razon,"why"));
    const primaryRequirement = meaningful(item.requisito) ? item.requisito : eligibilityFor(item);
    if (primaryRequirement) {
      const requirement = element("p",null,"eligibility");
      requirement.append(element("strong",item.tipo === "Evento" ? "Para asistir" : "Quién puede postular"),document.createTextNode(primaryRequirement));
      body.append(requirement);
    }
    const savedRecord = tracked[item.id];
    if (savedRecord && !onlySaved) body.append(element("p",
      savedRecord.estado === "Postulada" ? "Ya postulé" : trackingStates.includes(savedRecord.estado) ? savedRecord.estado : "Por revisar",
      "topics"));

    const essentials = element("dl",null,"facts facts-essential");
    const closing = item.cierreExacto ? dateTime.format(new Date(item.cierreExacto)) + " (hora Bolivia)" :
      item.cierre && Number.isFinite(days) ? dateFormat.format(new Date(item.cierre + "T12:00:00-04:00")) :
      state === "Permanente" ? "Registro permanente" : "Fecha no publicada";
    const {labor,pay,coverage,fee} = termsFor(item);
    addFact(essentials,item.fechaTipo || (item.tipo === "Evento" ? "Fecha del evento" : item.tipo === "Curso" ? "Inscripción hasta" : "Postulación hasta"),
      closing + (item.plazoDetalle && !item.cierreExacto ? " · " + item.plazoDetalle : ""),urgent ? "fact-priority fact-urgent" : "fact-priority");
    if (state === "Próxima" && item.apertura) addFact(essentials,"Inscripciones desde",dateFormat.format(new Date(item.apertura + "T12:00:00-04:00")),"fact-priority");
    addFact(essentials,"Modalidad",item.modalidad || modalityNames[modalityFor(item)]);
    addFact(essentials,item.destino ? "Destino" : "Lugar",item.destino || item.lugar);
    addFact(essentials,item.duracion ? "Duración" : "Jornada",item.duracion || item.jornada);
    if (labor) addFact(essentials,"Remuneración",pay === "Remunerado" ? "Remunerado · monto no publicado" : pay || "No informada");
    if (fee || item.tipo === "Curso") addFact(essentials,"Costo",fee || "No informado");
    addFact(essentials,item.tipo === "Financiamiento" ? "Financiamiento" : "Cobertura o apoyo",coverage);
    body.append(essentials);
    const actions = element("div",null,"actions");
    const official = publicAccess(item) && safeUrl(item.url);
    if (!official) addFact(essentials,"Acceso","Sin acceso público confirmado");
    else if (/registro publico verificado|crea(?:r)? una cuenta|requiere cuenta|con (?:una )?cuenta de|con cuenta en/.test(fold(item.requisito))) {
      addFact(essentials,"Acceso","Registro personal");
    }
    if (official) {
      const source = link(item.enlaceNoticia ? "Ver la noticia" : item.enlaceGeneral ? "Ir al sitio oficial" : "Ver convocatoria",official);
      source.setAttribute("aria-label","Ver convocatoria de " + item.titulo + " en " + new URL(official).hostname.replace(/^www\./,""));
      actions.append(source);
    }
    if (official) for (const [label,value] of [["Ver bases",item.bases],["Postular",item.postular]]) {
      const target = safeUrl(value);
      if (!target || target === official) continue;
      const extra = link(label,target);
      extra.setAttribute("aria-label",label + ": " + item.titulo);
      actions.append(extra);
    }
    const save = element("button",savedRecord ? "Quitar" : "Guardar");
    save.type = "button";
    save.dataset.action = "save";
    save.setAttribute("aria-pressed",String(Boolean(savedRecord)));
    save.onclick = () => setTracked(item,savedRecord ? null : "Por revisar","save");
    actions.append(save);
    body.append(actions);
    if (savedRecord && onlySaved) body.append(workbench(item,savedRecord));
    node.append(opportunityImage(item),cover,body);
    return node;
  }

  const sectorButtons = [...document.querySelectorAll("[data-sector]")];
  const panel = byId("panel");
  const radarParts = [byId("inicio")];
  const locationMenu = byId("ubicacion");
  const topicMenu = byId("temas");
  const departmentNames = {
    beni:"Beni",chuquisaca:"Chuquisaca",cochabamba:"Cochabamba","la-paz":"La Paz",oruro:"Oruro",
    pando:"Pando",potosi:"Potosí","santa-cruz":"Santa Cruz",tarija:"Tarija"
  };
  const localPlaces = {
    beni:/\b(?:beni|trinidad|riberalta|guayaramerin|san borja|rurrenabaque)\b/,
    chuquisaca:/\b(?:chuquisaca|sucre|monteagudo|camargo)\b/,
    cochabamba:/\b(?:cochabamba|quillacollo|sacaba|chapare|villa tunari|punata)\b/,
    "la-paz":/\b(?:la paz|el alto|guanay|caranavi|yungas|viacha|copacabana|achacachi)\b/,
    oruro:/\b(?:oruro|huanuni|challapata)\b/,
    pando:/\b(?:pando|cobija|porvenir)\b/,
    potosi:/\b(?:potosi|uyuni|tupiza|llallagua|villazon)\b/,
    "santa-cruz":/\b(?:santa cruz|montero|warnes|camiri|cotoca|san ignacio de velasco)\b/,
    tarija:/\b(?:tarija|yacuiba|bermejo|villamontes|villa montes)\b/
  };
  const latam = /\b(?:america latina|latinoamerica|iberoamerica|caribe|americas|argentina|brasil|chile|colombia|costa rica|cuba|ecuador|el salvador|guatemala|haiti|honduras|mexico|nicaragua|panama|paraguay|peru|republica dominicana|uruguay|venezuela|belice|guyana|surinam)\b/;
  const defaultLocation = "la-paz";
  const routes = {
    trabajo:"Trabajo", pasantias:"Pasantía", becas:"Beca", cursos:"Curso",
    voluntariado:"Voluntariado", eventos:"Eventos y concursos", fondos:"Financiamiento", intercambios:"Intercambio"
  };
  const locationNames = {todas:"Todas las ubicaciones",bolivia:"Bolivia",...departmentNames,latam:"América Latina y el Caribe"};
  const locationButtons = new Map();
  const applicantProfiles = {egresado:"Egresado sin título",titulado:"Con título universitario"};
  const applicantMenu = byId("perfil-postulacion");
  const applicantButtons = new Map();
  const topicButtons = new Map();

  let currentLocation = defaultLocation;
  let currentApplicantProfile = "";
  const modalityMenu = byId("modalidad");
  const modalityButtons = new Map();
  const pickers = Array.from(document.querySelectorAll(".radar-options"));


  const isNational = item => item.nacional === true || item.alcance === "nacional";

  function departmentsFor(item) {
    if (Array.isArray(item.departamentos)) return item.departamentos;
    const place = fold(item.lugar);
    const local = place.split(/\s+[·|]\s+/).find(part => !/^(presencial|remoto|virtual|hibrido)$/.test(part)) || "";
    if (latam.test(local) && !/\bbolivia\b/.test(local)) return [];
    return Object.keys(departmentNames).filter(key => localPlaces[key].test(place));
  }

  function matchesLocation(item, selection) {
    if (selection === "todas") return true;
    const departments = departmentsFor(item);
    if (Object.hasOwn(departmentNames,selection)) {
      // Entra lo del departamento y todo lo que se puede hacer desde ahí: virtual, nacional o internacional.
      if (departments.includes(selection)) return true;
      const virtual = ["virtual","hibrida"].includes(modalityFor(item)) || /\b(?:en linea|virtual|remot[oa])\b/.test(fold(item.lugar));
      if (departments.length) return virtual;
      if (!["Empleo","Consultoría","Pasantía"].includes(item.tipo)) return true;
      return virtual || /\bbolivia\b/.test(fold(item.lugar));
    }
    const place = fold(item.lugar);
    const inBolivia = isNational(item) || item.alcance === "bolivia" ||
      departments.length > 0 || /\bbolivi(?:a|an[oa]s?)\b/.test(place);
    return selection === "bolivia" ? inBolivia : inBolivia || item.alcance === "latam" || latam.test(place);
  }

  function belongsTo(item, type) {
    if (type === "Eventos y concursos") return ["Evento","Concurso","Admisión"].includes(item.tipo);
    return type === "Todas" ||
      (type === "Trabajo" ? ["Empleo","Consultoría"].includes(item.tipo) : item.tipo === type);
  }

  function applicantProfileMatch(item, profile) {
    // Use the eligibility fields, where a degree is more likely to be a requirement.
    const clauses = [item.elegibilidad,item.requisito].filter(Boolean)
      .flatMap(value => fold(value).split(/[.!?;\n]+/));
    const degree = /\b(?:licenciad[oa]s?|licenciatura|titulos? (?:universitari[oa]s?|profesional(?:es)?|de (?:grado|pregrado)|en provision nacional)|grado universitario concluido|abogad[oa]s? titulad[oa]s?)\b/;
    const technicalTitle = /\b(?:titulos? (?:de )?tecnicos?|tecnic[oa]s? (?:superior(?:es)?|medio(?:s)?)|titulad[oa]s? (?:a nivel|como) tecnic[oa]s?)\b/;
    const requiresDegree = /\b(?:(?:requisito|indispensable)[: ]+titulo (?:universitario|profesional)|(?:titulo (?:universitario|profesional)|titulacion) (?:obligatori[oa]|indispensable))\b/;
    if (profile === "egresado") {
      if (/^Postulación antes de concluir el grado/.test(item.elegibilidad || "")) return "Admisión condicionada al título";
      if (/^(Convocatoria por edad y residencia|Acceso público a la transmisión|Ingreso por edad y compromiso social)/.test(item.elegibilidad || "")) return "Revisar requisitos";
      const rejectsGraduates = /\bno (?:se )?(?:admiten?|aceptan?) egresad[oa]s?\b/;
      if (clauses.some(clause => requiresDegree.test(clause) || rejectsGraduates.test(clause))) return "";
      const acceptsGraduates = clauses.some(clause => /\begresad[oa]s?\b/.test(clause) &&
        !/no (?:aclara|indica|especifica|confirma|apta|apto)|por confirmar|confirmar si|prioridad personal|no consta|sin confirmar|verificar si|excluye egresad/.test(clause) &&
        !/\begresad[oa]s? (?:(?:ya |debidamente )?titulad[oa]s?|con (?:un )?titulo|(?:de|en) (?:una? )?(?:maestria|doctorado|posgrado))\b/.test(clause));
      if (acceptsGraduates) return "El aviso acepta egresados";
      const restrictedToStudents = /\b(?:(?:solo|exclusiv[oa](?:mente)?) (?:a |para )?|(?:se requiere|requisito:?)[ ]+ser )(?:estudiantes?|bachiller(?:es)?)\b/;
      if (item.tipo !== "Curso" || clauses.some(clause => restrictedToStudents.test(clause)) ||
          applicantProfileMatch(item,"titulado")) return "";
      const openToPublic = clauses.some(clause => /\b(?:abiert[oa] al publico|publico (?:en )?general|cualquier persona)\b/.test(clause));
      return openToPublic ? "Curso abierto al público" : "El aviso del curso no indica que se requiera título";
    }
    const acceptsDegrees = clauses.some(clause => {
      const requirements = clause
        .replace(/\b(?:becas? (?:de|para)|estudiantes? (?:de|en)|egresad[oa]s? (?:de|en)|(?:estudiar|cursar|ingresar a|para|ingreso a|postular a))\s+(?:(?:la|una|un|programas? de)\s+)?licenciatura\b/g,"")
        .replace(/\b(?:estudiantes?|alumn[oa]s?) (?:de|del|en) [^,]{0,55}\b(?:la|una) licenciatura\b/g,"")
        .replace(/\b(?:no (?:se )?(?:requiere|exige|solicita)|sin(?: necesidad de)?)\s+(?:un\s+|el\s+)?titulos? (?:universitari[oa]s?|profesional(?:es)?|de (?:grado|pregrado)|en provision nacional)\b/g,"");
      return degree.test(requirements) || (/\b(?:egresad[oa]s? o |estudiantes?(?:, egresad[oa]s?)? y )titulad[oa]s?\b/.test(requirements) &&
        !technicalTitle.test(requirements));
    });
    return acceptsDegrees ? "El aviso menciona un título universitario entre los perfiles admitidos" : "";
  }

  function matchesFilters(item) {
    if (!matchesLocation(item,currentLocation) || (onlySaved ? !tracked[item.id] : !isOpen(item) || !publicAccess(item))) return false;
    return (!currentApplicantProfile || applicantProfileMatch(item,currentApplicantProfile)) &&
      (!selectedModalities.size || selectedModalities.has(modalityFor(item))) &&
      (!selectedTopics.size || areaGroupsFor(item).some(topic => selectedTopics.has(topic)));
  }

  function routeWithLocation(route) {
    const query = new URLSearchParams({ubicacion:currentLocation});
    if (currentApplicantProfile) query.set("perfil",currentApplicantProfile);
    for (const modality of selectedModalities) query.append("modalidad",modality);
    for (const topic of selectedTopics) query.append("area",topic);
    return "#" + route + "?" + query.toString();
  }

  function optionButton(menu,key,name,buttons,onSelect) {
    const button = element("button",name,"filter-option");
    button.type = "button";
    button.addEventListener("click",() => onSelect(key));
    menu.append(button);
    buttons.set(key,button);
  }

  function syncFilters() {
    const locationName = locationNames[currentLocation];
    byId("ubicacion-activa").textContent = locationName;
    for (const [key,button] of locationButtons) button.setAttribute("aria-pressed",String(key === currentLocation));
    byId("perfil-activo").textContent = applicantProfiles[currentApplicantProfile] || "Cualquiera";
    byId("ubicacion-activa").closest("summary").toggleAttribute("data-active",currentLocation !== defaultLocation);
    for (const [key,button] of applicantButtons) button.setAttribute("aria-pressed",String(key === currentApplicantProfile));
    applicantMenu.closest("details").querySelector("summary").toggleAttribute("data-active",Boolean(currentApplicantProfile));
    byId("abrir-top").href = routeWithLocation("top");
    syncChoices(topicMenu,topicButtons,selectedTopics,groupedTopics,"tema-activo","temas");
    syncChoices(modalityMenu,modalityButtons,selectedModalities,modalityNames,"modalidad-activa","modalidades");
  }

  function syncChoices(menu,buttons,selected,names,captionId,plural) {
    for (const [key,button] of buttons) {
      button.setAttribute("aria-pressed",String(key ? selected.has(key) : !selected.size));
    }
    const caption = selected.size > 1 ? selected.size + " " + plural : names[[...selected][0]] || (plural === "temas" ? "Todas" : "Cualquiera");
    byId(captionId).textContent = caption;
    menu.closest("details").querySelector("summary").toggleAttribute("data-active",selected.size > 0);
  }

  function applyFilters(closePicker) {
    syncFilters();
    history.replaceState(null,"",routeWithLocation("radar"));
    if (closePicker) {
      closePicker.open = false;
      closePicker.querySelector("summary").focus();
    }
    draw();
  }

  for (const [key,name] of Object.entries(locationNames)) {
    optionButton(locationMenu,key,name,locationButtons,key => {
      currentLocation = key;
      applyFilters(locationMenu.closest("details"));
    });
  }

  for (const [key,label] of [["","Cualquier perfil"],...Object.entries(applicantProfiles)]) {
    optionButton(applicantMenu,key,label,applicantButtons,key => {
      currentApplicantProfile = key;
      applyFilters(applicantMenu.closest("details"));
    });
  }

  function addChoices(menu,buttons,selected,names,allLabel) {
    for (const [key,name] of [["",allLabel],...Object.entries(names)]) {
      optionButton(menu,key,name,buttons,key => {
        if (!key) selected.clear();
        else if (selected.has(key)) selected.delete(key);
        else selected.add(key);
        applyFilters();
      });
    }
  }

  addChoices(topicMenu,topicButtons,selectedTopics,groupedTopics,"Todos los temas");
  addChoices(modalityMenu,modalityButtons,selectedModalities,modalityNames,"Cualquier modalidad");

  for (const picker of pickers) {
    picker.addEventListener("toggle",() => {
      if (picker.open) for (const other of pickers) if (other !== picker) other.open = false;
    });
  }
  document.addEventListener("click",event => {
    if (!event.target.closest(".radar-options")) for (const picker of pickers) picker.open = false;
  });
  document.addEventListener("keydown",event => {
    if (event.key !== "Escape") return;
    const active = pickers.find(picker => picker.open);
    if (!active) return;
    active.open = false;
    active.querySelector("summary").focus();
  });

  for (const button of sectorButtons) {
    const type = button.dataset.sector;
    const route = Object.keys(routes).find(key => routes[key] === type);
    button.addEventListener("click",() => { location.hash = routeWithLocation(route); });
  }

  function drawSectors() {
    const open = items.filter(item => isOpen(item) && publicAccess(item));
    globalThis.radarMapa?.(Object.fromEntries(Object.keys(departmentNames).map(key =>
      [key,[open.filter(item => departmentsFor(item).includes(key)).length,open.filter(item => matchesLocation(item,key)).length]])));
    const available = items.filter(matchesFilters);
    for (const button of sectorButtons) {
      const count = available.filter(item => belongsTo(item,button.dataset.sector)).length;
      button.querySelector(".sector-count").textContent = items.length ? String(count) : "–";
      button.toggleAttribute("data-vacio",!count);
    }
    // Primero lo que cierra antes, solo entre lo que va con su perfil o su área.
    const suits = item => (workTypes.includes(item.tipo) ? (item.areas || []).includes("gobierno") : politicalFocus(item) && inProfileArea(item)) && !(applicantProfileMatch(item,"titulado") && !applicantProfileMatch(item,"egresado") && currentApplicantProfile !== "titulado");
    const candidates = available.filter(suits);
    const closing = candidates.filter(item => item.cierre).sort((a,b) => deadlineOrder(a) - deadlineOrder(b) || score(b) - score(a));
    onlyTop = true;
    const best = (closing.length ? closing : recommended(candidates)).slice(0,8);
    onlyTop = false;
    byId("mejores").replaceChildren(...(best.length ? best.map(bestRow) : items.length ?
      [element("p","No hay opciones con estos filtros. Prueba cambiando alguno.","empty")] : []));
  }

  const monthName = new Intl.DateTimeFormat("es-BO",{month:"short",timeZone:"America/La_Paz"});
  let openCard = "";
  const sectorOf = item => sectorButtons.map(button => button.dataset.sector).find(type => belongsTo(item,type)) || "";
  function bestRow(item) {
    const node = element("button",null,"fila");
    node.type = "button";
    const days = deadline(item);
    const urgent = status(item) === "Abierta" && days >= 0 && days <= 7 && !item.fechaTipo;
    const when = element("span",null,"fecha" + (urgent ? " ya" : ""));
    if (item.cierre) when.append(element("b",String(Number(item.cierre.slice(8)))),document.createTextNode(
      !urgent ? monthName.format(new Date(item.cierre + "T12:00:00-04:00")).replace(".","") : days === 0 ? "hoy" : days === 1 ? "mañana" : "en " + days + " días"));
    else when.textContent = status(item) === "Permanente" ? "Siempre abierta" : "Sin fecha";
    const text = element("span");
    const ribbon = element("small",isConsultancy(item) ? "Consultoría" : item.tipo,"cinta");
    ribbon.dataset.seccion = sectorOf(item);
    text.append(element("strong",item.titulo),element("small",item.organizacion),element("small",item.destino || item.lugar));
    text.append(ribbon);
    node.append(when,text);
    node.onclick = () => { openCard = "oportunidad-" + item.id; location.hash = routeWithLocation(Object.keys(routes).find(key => routes[key] === sectorOf(item)) || "top"); };
    return node;
  }

  let kasOpen = false;

  function kasCard() {
    const details = element("details",null,"card resource-card");
    details.open = kasOpen;
    details.ontoggle = () => { kasOpen = details.open; };
    const grid = element("div",null,"results");
    for (const [name,state,description,links] of base.kas) {
      const node = element("article",null,"card research");
      const actions = element("div",null,"actions");
      for (const [label,url] of links) if (globalThis.radarAccesos?.has(safeUrl(url))) actions.append(link(label,url));
      if (!actions.childElementCount) continue;
      node.append(element("span",state,"tag"),element("h3",name),element("p",description,"why"),actions);
      grid.append(node);
    }
    details.append(element("summary","KAS Bolivia · Programas, becas y contacto"),grid);
    return details;
  }

  function recommended(list) {
    const selectedDepartment = Object.hasOwn(departmentNames,currentLocation) ? currentLocation : null;
    return list.sort((a,b) => {
      const closed = Number(status(a) === "Cerrada") - Number(status(b) === "Cerrada");
      if (closed) return closed;
      if (onlyTop || ["Curso","Beca","Eventos y concursos"].includes(category)) {
        const priority = item => {
          if (!politicalFocus(item) || !["Abierta","Permanente"].includes(status(item))) return 0;
          if (item.tipo === "Beca" && /^Convocatoria por edad y residencia/.test(item.elegibilidad || "")) return 6;
          if (item.tipo === "Evento" && item.cierre && item.modalidad === "Virtual") return 5;
          if (onlyTop && departmentsFor(item).includes("la-paz") && item.tipo === "Voluntariado") return 5;
          if (onlyTop && applicantProfileMatch(item,"titulado") && !applicantProfileMatch(item,"egresado") && currentApplicantProfile !== "titulado") return 1;
          if (item.tipo === "Beca" && item.cierre) return 4;
          if (item.tipo === "Curso" && freeCourse(item)) {
            if (/oratoria|liderazgo publico|incidencia ciudadana|negociacion y construccion|mediacion/.test(fold(item.titulo))) return 4;
            return 3;
          }
          return 2;
        };
        const difference = priority(b) - priority(a);
        if (difference) return difference;
        if (a.tipo === "Evento" && b.tipo === "Evento" && priority(a) && deadline(a) !== deadline(b)) return deadline(a)-deadline(b);
      }
      if (selectedDepartment && !onlyTop && !onlySaved) {
        const localFirst = Number(departmentsFor(b).includes(selectedDepartment)) - Number(departmentsFor(a).includes(selectedDepartment));
        if (localFirst) return localFirst;
      }
      return score(b)-score(a) || deadline(a)-deadline(b) || a.titulo.localeCompare(b.titulo,"es");
    });
  }

  function draw() {
    const savedCount = Object.keys(tracked).length;
    const savedLink = byId("abrir-guardadas");
    savedLink.textContent = "Convocatorias guardadas (" + savedCount + ")";
    if (panel.hidden) {
      drawSectors();
      return;
    }
    const button = sectorButtons.find(button => button.dataset.sector === category);
    const categoryLabel = button?.querySelector(".sector-name").textContent;
    byId("panel-titulo").textContent = onlySaved ? "Convocatorias guardadas" : onlyTop ? "Para ti" : categoryLabel || "Oportunidades";

    const candidates = onlySaved
      ? Object.entries(tracked).map(([id,record]) => items.find(item => item.id === id) || record.item).filter(Boolean)
      : items;
    const filtered = candidates.filter(item => {
      const alias = /konrad.adenauer/i.test(item.organizacion) ? "KAS" : "";
      const eligible = onlySaved || matchesFilters(item) && (!onlyTop ||
        ["Abierta","Permanente"].includes(status(item)) && inProfileArea(item));
      return belongsTo(item,category) && eligible &&
        matches(search,[item.titulo,item.organizacion,item.tipo,item.razon,item.lugar,item.temas?.join(" "),alias,
          item.requisito,item.elegibilidad,item.modalidad,item.destino,item.duracion,item.inscripcion,politicalFocus(item),
          paidWork(item) ? "remunerado remunerada" : "",termsFor(item).fee,
          freeCourse(item) ? "gratis gratuito gratuita" : "",areaGroupsFor(item).map(key => groupedTopics[key]).join(" ")]);
    });
    const selectedDepartment = Object.hasOwn(departmentNames,currentLocation) ? currentLocation : null;
    recommended(filtered);
    const results = [];
    if (category === "Eventos y concursos" && !search && (!selectedTopics.size || selectedTopics.has("politica"))) {
      const agendas = element("details",null,"civic-agenda");
      agendas.append(element("summary","Agendas políticas de Bolivia"));
      const nav = element("nav");
      nav.setAttribute("aria-label","Agendas institucionales de Bolivia");
      for (const [name,url] of [
        ["Diputados · sesiones","https://diputados.gob.bo/sesiones-ordinarias/"],
        ["Senado","https://senado.gob.bo/"],
        ["KAS Bolivia","https://www.kas.de/es/web/bolivien/veranstaltungen"],
        ["FES Bolivia","https://bolivia.fes.de/actividade.html"],
        ["Fundación Jubileo","https://jubileobolivia.org.bo/"],
        ["IDEA Internacional","https://www.idea.int/country-info/BO"]
      ]) if (globalThis.radarAccesos?.has(safeUrl(url))) nav.append(link(name,url));
      agendas.append(nav);
      results.push(agendas);
      if (!filtered.length) results.push(element("p","Sin eventos para esta selección. Puedes revisar las agendas institucionales.","empty"));
    }
    if (category === "Trabajo") {
      for (const [label,consultancy] of [["Empleos",false],["Consultorías",true]]) {
        const group = filtered.filter(item => isConsultancy(item) === consultancy);
        if (!group.length) continue;
        results.push(element("h3",label + " · " + group.length,"results-group"),...group.map(card));
      }
    } else {
      results.push(...filtered.map(card));
    }
    const showKas = !onlySaved && (category === "Todas" || category === "Pasantía") &&
      /\bkas\b|konrad|adenauer/.test(fold(search));
    if (showKas) results.push(kasCard());
    const totals = filtered.length === 1 ? "1 oportunidad" : filtered.length + " oportunidades";
    const scope = locationNames[currentLocation];
    const condition = [...selectedModalities].map(modality => modalityNames[modality]).join(", ");
    const topicNames = [...selectedTopics].map(topic => groupedTopics[topic]).join(", ");
    const meta = onlySaved ? [filtered.length === 1 ? "1 guardada" : filtered.length + " guardadas"] :
      [scope,totals,applicantProfiles[currentApplicantProfile],condition,topicNames,showKas && "Ficha de la institución"];
    byId("panel-meta").replaceChildren(...meta.filter(Boolean).map(value => element("span",value,"panel-chip")));
    byId("resultados").replaceChildren(...(results.length ? results :
      [element("p",onlySaved && !savedCount ? "Todavía no guardaste ninguna convocatoria." : search ? "Sin coincidencias. Prueba otra palabra o borra la búsqueda." : "No hay oportunidades para esta selección. Puedes cambiar los filtros desde el inicio.","empty")]));
  }

  function renderRoute(shouldFocus = false) {
    const [route,query] = location.hash.slice(1).split("?",2);
    const params = new URLSearchParams(query);
    const requestedLocation = params.get("ubicacion");
    currentLocation = Object.hasOwn(locationNames,requestedLocation) ? requestedLocation :
      ["kas","seguimiento","top"].includes(route) ? "todas" : defaultLocation;
    const requestedProfile = params.get("perfil");
    currentApplicantProfile = Object.hasOwn(applicantProfiles,requestedProfile) ? requestedProfile : "";
    if (params.has("nivel")) {
      params.delete("nivel");
      history.replaceState(null,"","#" + route + (params.size ? "?" + params.toString() : ""));
    }
    selectedModalities.clear();
    for (const modality of params.getAll("modalidad")) {
      if (Object.hasOwn(modalityNames,modality)) selectedModalities.add(modality);
    }
    selectedTopics.clear();
    for (const requestedTopic of params.getAll("area")) {
      const group = groupTopic(requestedTopic);
      if (Object.hasOwn(groupedTopics,group)) selectedTopics.add(group);
    }
    syncFilters();

    const categoryRoute = route === "trabajos" ? "trabajo" : route;
    category = Object.hasOwn(routes,categoryRoute) ? routes[categoryRoute] : "Todas";
    search = route === "kas" ? "KAS" : "";
    searchBox.value = search;
    onlySaved = route === "seguimiento";
    onlyTop = route === "top";
    byId("perfil-area").hidden = !onlyTop;
    if (route === "kas") kasOpen = true;
    panel.hidden = category === "Todas" && !search && !onlySaved && !onlyTop;
    for (const part of radarParts) part.hidden = !panel.hidden;
    byId("nombre").hidden = panel.hidden;
    panel.querySelector(".panel-head").dataset.seccion = category;
    for (const picker of pickers) picker.open = false;
    byId("volver-radar").href = routeWithLocation("radar");
      byId("abrir-guardadas").href = routeWithLocation("seguimiento");
    byId("abrir-top").setAttribute("aria-current",onlyTop ? "page" : "false");
    byId("abrir-guardadas").setAttribute("aria-current",onlySaved ? "page" : "false");
    draw();

    if (shouldFocus) {
      window.scrollTo(0,0);
      (panel.hidden ? locationMenu.closest("details").querySelector("summary") : byId("panel-titulo")).focus({preventScroll:true});
      const target = openCard && byId(openCard);
      openCard = "";
      if (target) target.scrollIntoView({block:"start"});
    }
  }
  async function update() {
    try {
      const res = await fetch(location.protocol === "file:" ? "actualizaciones.json" : new URL("actualizaciones.json", location.href), {cache:"no-store"});
      if (!res.ok) return;
      const data = await res.json();
      const combined = new Map(base.oportunidades.map(item => [item.id,item]));
      let migrated = false;
      const idsByUrl = new Map();
      for (const item of base.oportunidades) {
        const url = safeUrl(item.url);
        if (url) idsByUrl.set(url,idsByUrl.has(url) ? null : item.id);
      }
      const live = data.oportunidades || [];
      const liveUrlCounts = new Map();
      for (const item of live) {
        const url = safeUrl(item.url);
        if (url) liveUrlCounts.set(url,(liveUrlCounts.get(url) || 0) + 1);
      }
      for (const item of live) {
        const url = safeUrl(item.url);
        if (!item.id || !url) continue;
        const id = !combined.has(item.id) && liveUrlCounts.get(url) === 1 ? idsByUrl.get(url) || item.id : item.id;
        const current = combined.get(id);
        combined.set(id,{...current,...item,id});
        if (id !== item.id && tracked[item.id]) {
          tracked[id] ??= {...tracked[item.id],item:combined.get(id)};
          delete tracked[item.id];
          migrated = true;
        }
      }
      if (migrated) persistTracked();
      items = [...combined.values()];
      revisionStamp = data.revisado;
      refreshAvailability();
    } catch {}
  }
  window.addEventListener("hashchange",() => renderRoute(true));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      refreshAvailability();
      update();
    }
  });
  renderRoute();
  refreshAvailability();
  update();
  if (location.protocol !== "file:") setInterval(update, 300000);
})();
