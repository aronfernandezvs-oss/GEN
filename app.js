(() => {
  const byId = id => document.getElementById(id);
  const base = globalThis.radarBase;
  const dateFormat = new Intl.DateTimeFormat("es-BO", {dateStyle:"medium", timeZone:"America/La_Paz"});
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
  let tracked = {};
  try { tracked = JSON.parse(localStorage.getItem("rumbo-civico-seguimiento")) || {}; } catch {}
  let items = base.oportunidades;
  let category = "Todas";
  let search = "";
  let onlySaved = false;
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
    if (deadline(item) < 0) return "Cerrada";
    if (item.estado === "Próxima" && item.apertura && item.apertura <= today()) return "Abierta";
    return item.estado;
  }
  function score(item) {
    const days = deadline(item);
    const current = status(item);
    const interests = fold([item.titulo,...(item.temas || [])].join(" "));
    const publicInterest = /liderazgo|gestion publica|politicas publicas|democracia|transparencia|derechos|cooperacion|participacion|incidencia|servicio publico|gobernanza|desarrollo comunitario/.test(interests);
    const publicEmployer = Object.hasOwn(employerLabels,item.empleador) && ["municipal","nacional","departamental"].includes(item.empleador);
    const dateWeight = current === "Abierta" && days <= 14 ? (days <= 3 ? 18 : days <= 7 ? 12 : 6) : 0;
    const laPaz = !Object.hasOwn(departmentNames,currentLocation) && departmentsFor(item).includes("la-paz");
    return (item.afinidad || 0) * 8 + (publicInterest ? 20 : 0) + (publicInterest && publicEmployer ? 15 : 0) + dateWeight +
      (current === "Abierta" ? 20 : current === "Permanente" ? 13 : current === "Próxima" ? 4 : 0) +
      (item.tipo === "Curso" && item.costo === "Gratuito" ? 8 : 0) + (laPaz ? 17 : 0);
  }

  function setTracked(item, value) {
    if (value) tracked[item.id] = {estado:value, item};
    else delete tracked[item.id];
    try { localStorage.setItem("rumbo-civico-seguimiento", JSON.stringify(tracked)); } catch {}
    draw();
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
    derecho:["Derecho, política y gestión pública",/derecho|juridic|abogad|regulacion|legal|gestion publica|politicas publicas|democracia|gobernanza|transparencia|municipal|asuntos publicos/],
    medioambiente:["Medio ambiente",/medio ambiente|ambiental|ecolog|biodivers|sostenib|cambio clim|gestion de riesgos|resilien|reciclaje|residuos solidos|recursos hidric|conservacion|transicion energetica/],
    salud:["Salud, medicina, enfermería y nutrición",/medic|enfermer|nutri|fisioter|salud|radiolog|salubr|hospital|optometr|farmac|odont|dental|bioquim/],
    sociales:["Ciencias sociales y comunicación",/social|comunicac|periodis|sociolog|antropolog|desarrollo comunitario|cooperacion|incidencia|relaciones internacionales|gestion cultural/],
    economicas:["Economía, administración y finanzas",/econom|administr|contab|financ|comerci|ventas|banca|tesorer|recursos humanos|talento humano|negocios|marketing|cobranz|presupuesto|auditor/],
    humanidades:["Humanidades y educación",/educaci|docen|pedagog|psicolog|linguist|traduc|bibliotec|histor|filosof|literatura|idioma|turismo/],
    agronomia:["Agronomía, alimentos y desarrollo rural",/agrono|agricol|agropec|agroaliment|veterin|ganader|alimento|forestal|gestion rural/],
    arquitectura:["Arquitectura, artes, diseño y urbanismo",/arquitect|urbanism|diseno graf|disenador|artes visu|artistic|ilustra|fotogra|audiovisual|paisaj/],
    farmaceuticas:["Farmacia, bioquímica y biotecnología",/farmac|bioquim|biotec|laboratorio clin/],
    geologia:["Geología, geografía y recursos naturales",/geologi|geogra|geotec|mineri|mineral|topograf|cartograf|recursos natural|petrol/],
    puras:["Ciencias puras, naturales y datos",/matemat|estadist|ciencia de datos|analitica de datos|analisis de datos|fisica|biolog|quimica|ecolog|biodivers|investigacion cientif/],
    ingenieria:["Ingeniería e industria",/ingenier|industrial|produccion|civil|automatiza|gestion ambiental|proyectista|energia|procesos|construct/],
    odontologia:["Odontología",/odont|dental|estomatol/],
    tecnologia:["Tecnología, informática y oficios técnicos",/tecnolo|informat|sistemas|soporte|programac|software|desarrollador|electri|mecanic|mantenimiento|operativ|operador|logist|inventario|almacen|distribuc|cibersegur|calder|refriger/]
  };
  const groupedTopics = {
    derecho:"Gobierno, derecho y participación",
    salud:"Salud",
    medioambiente:"Medio ambiente, agro y territorio",
    sociales:"Sociedad y comunicación",
    economicas:"Economía y administración",
    humanidades:"Educación y humanidades",
    arquitectura:"Arte, diseño y urbanismo",
    ingenieria:"Ciencia, ingeniería y tecnología"
  };
  const relatedTopics = {
    farmaceuticas:"salud",odontologia:"salud",agronomia:"medioambiente",geologia:"medioambiente",
    puras:"ingenieria",tecnologia:"ingenieria"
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
    const text = fold([item.titulo,...(item.temas || []),item.razon].join(" "));
    if (Array.isArray(item.areas) && item.areas.length) {
      const keys = new Set(item.areas);
      for (const topic of ["salud","medioambiente"]) {
        if (topics[topic][1].test(text)) keys.add(topic);
      }
      if (keys.has("odontologia") || keys.has("farmaceuticas")) keys.add("salud");
      return [...keys];
    }
    return Object.entries(topics).filter(([,topic]) => topic[1].test(text)).map(([key]) => key);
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

  function card(item) {
    const node = element("article",null,"card opportunity-card");
    node.dataset.type = isConsultancy(item) ? "Consultoría" : item.tipo;
    const labels = element("div",null,"badges");
    const days = deadline(item);
    const state = status(item);
    labels.append(element("span",node.dataset.type,"tag type-tag"));
    const employer = employerFor(item);
    if (employer && workTypes.includes(item.tipo)) labels.append(element("span",employer,"tag local"));
    const urgent = state === "Abierta" && days >= 0 && days <= 7 && !item.fechaTipo;
    labels.append(element("span",urgent ? (days ? "Cierra en " + days + " d" : "Cierra hoy") : state,
      "tag " + (urgent ? "soon" : "dim")));
    if (Object.hasOwn(departmentNames,currentLocation) && departmentsFor(item).includes(currentLocation)) {
      labels.append(element("span",departmentNames[currentLocation],"tag local"));
    } else if (isNational(item)) {
      labels.append(element("span","Nacional","tag nacional"));
    }
    node.append(labels,element("h3",item.titulo),element("p",item.organizacion,"org"));
    if (item.razon) node.append(element("p",item.razon,"why"));

    const facts = element("dl",null,"facts");
    const closing = item.cierre && Number.isFinite(days)
      ? dateFormat.format(new Date(item.cierre + "T12:00:00-04:00")) : "Fecha no publicada";
    const {labor,pay,coverage,fee} = termsFor(item);
    addFact(facts,item.fechaTipo || (item.tipo === "Evento" ? "Fecha del evento" : item.tipo === "Curso" ? "Inscripción hasta" : "Postulación hasta"),
      closing + (item.plazoDetalle ? " · " + item.plazoDetalle : ""),urgent ? "fact-priority fact-urgent" : "fact-priority");
    if (labor) addFact(facts,"Remuneración",pay === "Remunerado" ? "Remunerado · monto no publicado" : pay || "No informada","fact-priority");
    if (fee || ["Curso","Beca","Intercambio"].includes(item.tipo)) addFact(facts,"Costo de participación",fee || "No informado","fact-priority");
    addFact(facts,"Lugar",item.lugar);
    if (workTypes.includes(item.tipo)) addFact(facts,"Temas",[...new Set(topicsFor(item).map(groupTopic))].map(key => groupedTopics[key]).filter(Boolean).join(" · "));
    addFact(facts,"Modalidad",item.modalidad || modalityNames[modalityFor(item)] || "No publicada");
    addFact(facts,"Duración",item.duracion || (["Pasantía","Curso","Intercambio"].includes(item.tipo) ? "No publicada" : ""));
    addFact(facts,"Jornada",item.jornada);
    addFact(facts,"Inicio",item.inicio);
    addFact(facts,item.tipo === "Financiamiento" ? "Financiamiento" : "Cobertura o apoyo",coverage);
    node.append(facts);

    if (item.requisito) {
      const requirement = element("p",null,"requirement");
      requirement.append(element("strong",item.tipo === "Evento" ? "Para asistir. " : "Requisitos. "),document.createTextNode(item.requisito));
      node.append(requirement);
    }
    if (item.temas?.length) node.append(element("p",item.temas.join(" · "),"topics"));
    const actions = element("div",null,"actions");
    const official = safeUrl(item.url);
    const callToAction = state === "Por confirmar" ? "Consultar fuente" : item.tipo === "Curso" ? "Ver curso e inscripción" : item.tipo === "Evento" ? "Ver programa oficial" : "Ver convocatoria oficial";
    if (official) actions.append(link(callToAction,official));
    const saved = tracked[item.id]?.estado;
    const save = element("button",saved ? "Quitar" : "Guardar");
    save.type = "button";
    save.setAttribute("aria-pressed",String(Boolean(saved)));
    save.onclick = () => setTracked(item,saved ? null : "Guardada");
    actions.append(save);
    if (saved) {
      const applied = element("button",saved === "Postulada" ? "✓ Postulada" : "Marcar postulación");
      applied.type = "button";
      applied.setAttribute("aria-pressed",String(saved === "Postulada"));
      applied.onclick = () => setTracked(item,saved === "Postulada" ? "Guardada" : "Postulada");
      actions.append(applied);
    }
    node.append(actions);
    return node;
  }

  const sectorButtons = [...document.querySelectorAll("[data-sector]")];
  const panel = byId("panel");
  const radarParts = ["radar-stage","location-controls","sector-controls"].map(byId);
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
  const topicButtons = new Map();

  let currentLocation = defaultLocation;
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
      return departments.includes(selection) || isNational(item);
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

  function matchesFilters(item) {
    if (!matchesLocation(item,currentLocation) || (onlySaved ? !tracked[item.id] : status(item) === "Cerrada")) return false;
    return (!selectedModalities.size || selectedModalities.has(modalityFor(item))) &&
      (!selectedTopics.size || topicsFor(item).some(topic => selectedTopics.has(groupTopic(topic))));
  }

  function routeWithLocation(route) {
    const query = new URLSearchParams({ubicacion:currentLocation});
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
    syncChoices(topicMenu,topicButtons,selectedTopics,groupedTopics,"tema-activo","temas");
    syncChoices(modalityMenu,modalityButtons,selectedModalities,modalityNames,"modalidad-activa","modalidades");
  }

  function syncChoices(menu,buttons,selected,names,captionId,plural) {
    for (const [key,button] of buttons) {
      button.setAttribute("aria-pressed",String(key ? selected.has(key) : !selected.size));
    }
    const caption = selected.size > 1 ? selected.size + " " + plural : names[[...selected][0]] || "";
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
    const available = items.filter(matchesFilters);
    for (const button of sectorButtons) {
      const type = button.dataset.sector;
      const count = String(available.filter(item => belongsTo(item,type)).length);
      button.querySelector(".sector-count").textContent = count;
    }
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
      for (const [label,url] of links) actions.append(link(label,url));
      node.append(element("span",state,"tag"),element("h3",name),element("p",description,"why"),actions);
      grid.append(node);
    }
    details.append(element("summary","KAS Bolivia · Programas, becas y contacto"),grid);
    return details;
  }

  function draw() {
    if (panel.hidden) {
      drawSectors();
      return;
    }
    const button = sectorButtons.find(button => button.dataset.sector === category);
    const categoryLabel = button?.querySelector(".sector-name").textContent;
    byId("panel-titulo").textContent = onlySaved ? "Guardadas" : categoryLabel || "Oportunidades";

    const candidates = onlySaved
      ? Object.entries(tracked).map(([id,record]) => items.find(item => item.id === id) || record.item).filter(Boolean)
      : items;
    const filtered = candidates.filter(item => {
      const alias = /konrad.adenauer/i.test(item.organizacion) ? "KAS" : "";
      return belongsTo(item,category) && matchesFilters(item) &&
        matches(search,[item.titulo,item.organizacion,item.tipo,item.razon,item.lugar,item.temas?.join(" "),alias]);
    });
    const selectedDepartment = Object.hasOwn(departmentNames,currentLocation) ? currentLocation : null;
    filtered.sort((a,b) => {
      const closed = Number(status(a) === "Cerrada") - Number(status(b) === "Cerrada");
      if (closed) return closed;
      if (selectedDepartment) {
        const localFirst = Number(departmentsFor(b).includes(selectedDepartment)) - Number(departmentsFor(a).includes(selectedDepartment));
        if (localFirst) return localFirst;
      }
      return score(b)-score(a) || deadline(a)-deadline(b) || a.titulo.localeCompare(b.titulo,"es");
    });
    const results = [];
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
    const region = currentLocation;
    const localCount = Object.hasOwn(departmentNames,region) ? filtered.filter(item => departmentsFor(item).includes(region)).length : null;
    const totals = localCount === null ? (filtered.length === 1 ? "1 oportunidad" : filtered.length + " oportunidades") :
      localCount + (localCount === 1 ? " local" : " locales") + " · " +
      (filtered.length - localCount) + (filtered.length - localCount === 1 ? " nacional" : " nacionales");
    const scope = locationNames[currentLocation];
    const condition = [...selectedModalities].map(modality => modalityNames[modality]).join(", ");
    const topicNames = [...selectedTopics].map(topic => groupedTopics[topic]).join(", ");
    const meta = [scope,totals,condition,topicNames,showKas && "Ficha de la institución"];
    byId("panel-meta").replaceChildren(...meta.filter(Boolean).map(value => element("span",value,"panel-chip")));
    byId("resultados").replaceChildren(...(results.length ? results :
      [element("p",onlySaved ? "Aquí aparecerán las oportunidades que guardes y que coincidan con tus filtros." :
        "No hay oportunidades disponibles para esta selección. Puedes elegir otra ubicación o sector desde el radar.","empty")]));
  }

  function renderRoute(shouldFocus = false) {
    const [route,query] = location.hash.slice(1).split("?",2);
    const params = new URLSearchParams(query);
    const requestedLocation = params.get("ubicacion");
    currentLocation = Object.hasOwn(locationNames,requestedLocation) ? requestedLocation :
      ["kas","seguimiento"].includes(route) ? "todas" : defaultLocation;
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
    onlySaved = route === "seguimiento";
    if (route === "kas") kasOpen = true;
    panel.hidden = category === "Todas" && !search && !onlySaved;
    for (const part of radarParts) part.hidden = !panel.hidden;
    for (const picker of pickers) picker.open = false;
    byId("volver-radar").href = routeWithLocation("radar");
    draw();

    if (shouldFocus) {
      window.scrollTo(0,0);
      (panel.hidden ? locationMenu.closest("details").querySelector("summary") : byId("panel-titulo")).focus({preventScroll:true});
    }
  }
  async function update() {
    try {
      const res = await fetch(location.protocol === "file:" ? "actualizaciones.json" : new URL("actualizaciones.json", location.href), {cache:"no-store"});
      if (!res.ok) return;
      const data = await res.json();
      const combined = new Map(base.oportunidades.map(item => [item.id,item]));
      const idsByUrl = new Map();
      for (const item of base.oportunidades) {
        const url = safeUrl(item.url);
        if (url) idsByUrl.set(url,idsByUrl.has(url) ? null : item.id);
      }
      for (const item of data.oportunidades || []) {
        const url = safeUrl(item.url);
        if (!item.id || !url) continue;
        const id = combined.has(item.id) ? item.id : idsByUrl.get(url) || item.id;
        const current = combined.get(id);
        combined.set(id,{...current,...item,id});
        if (id !== item.id && tracked[item.id]) {
          tracked[id] ??= {...tracked[item.id],item:combined.get(id)};
          delete tracked[item.id];
        }
        if (!idsByUrl.has(url)) idsByUrl.set(url,id);
      }
      items = [...combined.values()];
      draw();
    } catch {}
  }
  window.addEventListener("hashchange",() => renderRoute(true));
  document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
  renderRoute();
  update();
  if (location.protocol !== "file:") setInterval(update, 300000);
})();
