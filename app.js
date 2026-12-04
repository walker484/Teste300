
// =====================================
// WALKER MIDIA - FIREBASE
// =====================================

const firebaseConfig = {
  apiKey: "AIzaSyDsZUHfZ7EBatnMwwR4FKgPWLjZybIm9KI",
  authDomain: "walker-midia.firebaseapp.com",
  databaseURL: "https://walker-midia-default-rtdb.firebaseio.com",
  projectId: "walker-midia",
  storageBucket: "walker-midia.firebasestorage.app",
  messagingSenderId: "223143706690",
  appId: "1:223143706690:web:3c9e81a0d21173a59caddb"
};

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.database();
const storage = firebase.storage();

let ref = null;
let dadosAtuais = {};
let filtroAtual = "todos";

// =====================================
// LOGIN
// =====================================

function mensagemLogin(texto) {
  const el = document.getElementById("msgLogin");
  el.textContent = texto;
  el.style.display = "block";
}

async function entrar() {
  const email = document.getElementById("email").value.trim();
  const senha = document.getElementById("senha").value;

  try {
    await auth.signInWithEmailAndPassword(email, senha);
  } catch (erro) {
    mensagemLogin("Erro ao entrar: " + erro.message);
  }
}

async function criarConta() {
  const email = document.getElementById("email").value.trim();
  const senha = document.getElementById("senha").value;

  if (senha.length < 6) {
    mensagemLogin("A senha precisa ter pelo menos 6 caracteres.");
    return;
  }

  try {
    await auth.createUserWithEmailAndPassword(email, senha);
  } catch (erro) {
    mensagemLogin("Erro ao criar conta: " + erro.message);
  }
}

auth.onAuthStateChanged(usuario => {
  if (usuario) {
    document.getElementById("login").style.display = "none";
    document.getElementById("sistema").style.display = "block";

    ref = db.ref("comprovantes");

    ref.on("value", snapshot => {
      dadosAtuais = snapshot.val() || {};
      mostrarTotal();
      atualizarLista();
    }, erro => {
      aviso("Erro ao carregar: " + erro.message);
    });
  } else {
    document.getElementById("login").style.display = "block";
    document.getElementById("sistema").style.display = "none";
  }
});

// =====================================
// AVISOS
// =====================================

function aviso(texto) {
  const el = document.getElementById("msgAviso");
  el.textContent = texto;
  el.style.display = "block";
}

// =====================================
// PRÉVIA DA FOTO
// =====================================

document.getElementById("arquivoFoto").addEventListener("change", function() {
  const arquivo = this.files[0];

  if (!arquivo) return;

  const leitor = new FileReader();

  leitor.onload = e => {
    const img = document.getElementById("previewImagem");
    img.src = e.target.result;
    img.style.display = "block";
  };

  leitor.readAsDataURL(arquivo);
});

// =====================================
// LEITURA OCR
// =====================================

async function lerComprovante() {
  const arquivo = document.getElementById("arquivoFoto").files[0];

  if (!arquivo) {
    aviso("Escolha uma foto primeiro.");
    return;
  }

  aviso("Lendo comprovante. Aguarde...");

  try {
    const resultado = await Tesseract.recognize(arquivo, "por");
    const texto = resultado.data.text;

    console.log(texto);

    const valor = extrairValor(texto);

    if (valor > 0) {
      document.getElementById("valor").value =
        valor.toFixed(2).replace(".", ",");

      aviso("Valor identificado! Confira antes de salvar.");
    } else {
      aviso("Não encontrei o valor. Digite manualmente.");
    }

  } catch (erro) {
    aviso("Não foi possível ler a imagem. Digite o valor.");
  }
}

function extrairValor(texto) {
  const linhas = texto.split(/\r?\n/);

  // Prioriza valores próximos de palavras comuns
  const prioridade = linhas.filter(l =>
    /valor|total|transferido|recebido|pagamento/i.test(l)
  );

  const procurar = prioridade.concat(linhas);

  for (const linha of procurar) {
    const valores = [...linha.matchAll(
      /R\$\s*([\d.]+,\d{2})/gi
    )];

    if (valores.length) {
      const v = valores[valores.length - 1][1]
        .replace(/\./g, "")
        .replace(",", ".");

      if (Number(v) > 0) return Number(v);
    }
  }

  return 0;
}

// =====================================
// CONVERTER VALOR
// =====================================

function converterValor(texto) {
  let v = String(texto).trim().replace(/\s/g, "");

  if (v.includes(",")) {
    v = v.replace(/\./g, "").replace(",", ".");
  }

  return Number(v);
}

function formatar(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

// =====================================
// SALVAR COMPROVANTE
// =====================================

async function salvar() {
  const usuario = auth.currentUser;
  if (!usuario || !ref) return;

  const arquivo = document.getElementById("arquivoFoto").files[0];
  const valor = converterValor(document.getElementById("valor").value);
  const descricao = document.getElementById("descricao").value.trim();
  const tipo = document.getElementById("tipo").value;

  if (!valor || valor <= 0 || !descricao) {
    aviso("Preencha o valor e a descrição corretamente.");
    return;
  }

  if (arquivo && !arquivo.type.startsWith("image/")) {
    aviso("Selecione um arquivo de imagem.");
    return;
  }

  const botao = document.querySelector(
    'button[onclick="salvar()"]'
  );

  botao.disabled = true;
  botao.textContent = "SALVANDO...";

  try {
    const novo = ref.push();
    let imagemUrl = "";

    if (arquivo) {
      aviso("Enviando imagem para o Firebase...");

      const caminho = "comprovantes/" +
        usuario.uid + "/" + novo.key;

      const arquivoRef = storage.ref(caminho);

      const envio = await arquivoRef.put(arquivo);
      imagemUrl = await envio.ref.getDownloadURL();
    }

    await novo.set({
      valor: valor,
      descricao: descricao,
      tipo: tipo,
      data: new Date().toLocaleString("pt-BR"),
      dataISO: new Date().toISOString(),
      imagemUrl: imagemUrl,
      arquivoNome: arquivo ? arquivo.name : "",
      uid: usuario.uid
    });

    limparFormulario();
    aviso("Comprovante salvo com sucesso!");

  } catch (erro) {
    aviso("Erro ao salvar: " + erro.message);
  } finally {
    botao.disabled = false;
    botao.textContent = "💾 SALVAR COMPROVANTE";
  }
}

// =====================================
// CADASTRAR DEPÓSITO
// =====================================

async function salvarDeposito() {
  const usuario = auth.currentUser;
  if (!usuario || !ref) return;

  const valor = converterValor(
    document.getElementById("valorDeposito").value
  );

  const descricao =
    document.getElementById("descricaoDeposito").value.trim();

  if (!valor || valor <= 0 || !descricao) {
    aviso("Informe o valor e a descrição do depósito.");
    return;
  }

  try {
    await ref.push({
      valor: valor,
      descricao: descricao,
      tipo: "Deposito",
      data: new Date().toLocaleString("pt-BR"),
      dataISO: new Date().toISOString(),
      imagemUrl: "",
      uid: usuario.uid
    });

    document.getElementById("valorDeposito").value = "";
    document.getElementById("descricaoDeposito").value = "";

    aviso("Depósito cadastrado com sucesso!");

  } catch (erro) {
    aviso("Erro ao cadastrar depósito: " + erro.message);
  }
}

// =====================================
// LIMPAR FORMULÁRIO
// =====================================

function limparFormulario() {
  document.getElementById("valor").value = "";
  document.getElementById("descricao").value = "";
  document.getElementById("arquivoFoto").value = "";

  const img = document.getElementById("previewImagem");
  img.src = "";
  img.style.display = "none";
}

// =====================================
// TOTAL GERAL
// =====================================

function mostrarTotal() {
  let total = 0;

  Object.values(dadosAtuais).forEach(item => {
    const valor = Number(item.valor);
    if (Number.isFinite(valor)) total += valor;
  });

  document.getElementById("total").textContent = formatar(total);
}

// =====================================
// PASTAS E BUSCA
// =====================================

function filtrar(tipo) {
  filtroAtual = tipo;

  const titulos = {
    todos: "📋 TODOS OS COMPROVANTES",
    Deposito: "🏦 DEPÓSITOS",
    "PIX recebido": "📥 PIX RECEBIDOS",
    "PIX enviado": "📤 PIX ENVIADOS",
    Outro: "📁 OUTROS COMPROVANTES"
  };

  document.getElementById("tituloLista").textContent =
    titulos[tipo] || "📋 COMPROVANTES";

  atualizarLista();
}

function buscar() {
  filtroAtual = "todos";
  atualizarLista();
}

function atualizarLista() {
  const lista = document.getElementById("lista");
  const termo = document.getElementById("busca").value
    .trim().toLowerCase();

  lista.innerHTML = "";

  let itens = Object.entries(dadosAtuais).reverse();

  itens = itens.filter(([id, item]) => {
    const tipo = item.tipo || "Outro";

    const combinaTipo =
      filtroAtual === "todos" || tipo === filtroAtual;

    const combinaBusca =
      !termo ||
      String(item.descricao || "").toLowerCase().includes(termo) ||
      String(item.valor || "").includes(termo);

    return combinaTipo && combinaBusca;
  });

  document.getElementById("quantidade").textContent =
    itens.length + " registro(s) encontrado(s)";

  if (!itens.length) {
    lista.textContent = "Nenhum comprovante encontrado.";
    return;
  }

  itens.forEach(([id, item]) => {
    const div = document.createElement("div");
    div.className = "item";

    const tipo = document.createElement("span");
    tipo.className = "tipo";
    tipo.textContent = item.tipo || "Outro";

    const valor = document.createElement("div");
    valor.className = "valor";
    valor.textContent = formatar(item.valor);

    const descricao = document.createElement("div");
    descricao.textContent = item.descricao || "Sem descrição";

    const data = document.createElement("div");
    data.className = "data";
    data.textContent = item.data || "";

    div.append(tipo, valor, descricao, data);

    if (item.imagemUrl) {
      const img = document.createElement("img");
      img.className = "foto";
      img.src = item.imagemUrl;
      img.alt = "Comprovante";
      img.loading = "lazy";
      div.appendChild(img);

      const link = document.createElement("a");
      link.className = "baixar";
      link.href = item.imagemUrl;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "⬇️ ABRIR / BAIXAR FOTO";
      div.appendChild(link);
    } else {
      const semFoto = document.createElement("div");
      semFoto.className = "data";
      semFoto.textContent = "Lançamento sem imagem";
      div.appendChild(semFoto);
    }

    lista.appendChild(div);
  });
}

// =====================================
// EXPORTAR LISTA
// =====================================

function baixarLista() {
  const itens = Object.values(dadosAtuais);

  if (!itens.length) {
    aviso("Não existem lançamentos para exportar.");
    return;
  }

  const linhas = [
    ["Tipo", "Descrição", "Valor", "Data"]
  ];

  itens.forEach(item => {
    linhas.push([
      item.tipo || "Outro",
      item.descricao || "",
      Number(item.valor || 0).toFixed(2).replace(".", ","),
      item.data || ""
    ]);
  });

  const csv = linhas.map(linha =>
    linha.map(campo =>
      '"' + String(campo).replace(/"/g, '""') + '"'
    ).join(";")
  ).join("\n");

  const arquivo = new Blob(
    ["\uFEFF" + csv],
    {type: "text/csv;charset=utf-8"}
  );

  const url = URL.createObjectURL(arquivo);
  const a = document.createElement("a");

  a.href = url;
  a.download = "walker-midia-comprovantes.csv";
  a.click();

  URL.revokeObjectURL(url);
}
