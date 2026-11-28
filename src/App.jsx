import { createContext, useContext, useState, useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  Outlet,
} from "react-router-dom";
import axios from "axios";

const api = axios.create({
  baseURL: "http://127.0.0.1:8000/api",
  headers: { Accept: "application/json" },
  timeout: 5000,
});

function pesanError(e) {
  if (e.response) {
    return "Server menjawab status " + e.response.status;
  }
  if (e.request) {
    return "Server tidak bisa dihubungi. Pastikan php artisan serve berjalan.";
  }
  return e.message;
}

function rupiah(angka) {
  return "Rp " + angka.toLocaleString("id-ID");
}

// ===== Custom hook =====
function useAmbilData(url) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [percobaan, setPercobaan] = useState(0);

  useEffect(() => {
    let batal = false;
    setLoading(true);
    setError("");

    api
      .get(url)
      .then((res) => {
        if (!batal) setData(res.data.data);
      })
      .catch((e) => {
        if (!batal) setError(pesanError(e));
      })
      .finally(() => {
        if (!batal) setLoading(false);
      });

    return () => {
      batal = true;
    };
  }, [url, percobaan]);

  function muatUlang() {
    setPercobaan((p) => p + 1);
  }

  return { data, loading, error, muatUlang };
}

// ===== Context keranjang =====
const KeranjangContext = createContext();

function KeranjangProvider(props) {
  const [keranjang, setKeranjang] = useState([]);

  const jumlahItem = keranjang.reduce((jumlah, item) => jumlah + item.qty, 0);
  const total = keranjang.reduce((jumlah, item) => jumlah + item.harga * item.qty, 0);

  function tambah(p) {
    const ada = keranjang.find((item) => item.id === p.id);
    if (ada) {
      if (ada.qty >= ada.stok) return;
      setKeranjang(
        keranjang.map((item) =>
          item.id === p.id ? { ...item, qty: item.qty + 1 } : item
        )
      );
    } else {
      setKeranjang([...keranjang, { ...p, qty: 1 }]);
    }
  }

  function ubahQty(id, nilai) {
    const qty = Number(nilai);
    const item = keranjang.find((i) => i.id === id);
    if (qty < 1 || qty > item.stok) return;
    setKeranjang(
      keranjang.map((i) => (i.id === id ? { ...i, qty: qty } : i))
    );
  }

  function hapus(id) {
    setKeranjang(keranjang.filter((item) => item.id !== id));
  }

  function kosongkan() {
    setKeranjang([]);
  }

  const nilai = { keranjang, jumlahItem, total, tambah, ubahQty, hapus, kosongkan };

  return (
    <KeranjangContext.Provider value={nilai}>
      {props.children}
    </KeranjangContext.Provider>
  );
}

function useKeranjang() {
  return useContext(KeranjangContext);
}

// ===== Komponen bersama =====
function PesanError(props) {
  return (
    <div>
      <p style={{ color: "red" }}>{props.pesan}</p>
      <button onClick={props.onUlang}>Coba Lagi</button>
    </div>
  );
}

function Layout() {
  const { jumlahItem } = useKeranjang();

  const gaya = ({ isActive }) => ({
    fontWeight: isActive ? "bold" : "normal",
    color: isActive ? "green" : "black",
    marginRight: 12,
  });

  return (
    <div>
      <header>
        <h1>POS Sederhana</h1>
        <nav>
          <NavLink to="/" end style={gaya}>Produk</NavLink>
          <NavLink to="/kasir" style={gaya}>Kasir ({jumlahItem})</NavLink>
          <NavLink to="/riwayat" style={gaya}>Riwayat</NavLink>
        </nav>
      </header>
      <hr />
      <main>
        <Outlet />
      </main>
    </div>
  );
}

// ===== Halaman =====
function Produk() {
  const { tambah } = useKeranjang();
  const { data: produk, loading, error, muatUlang } = useAmbilData("/products");
  const [cari, setCari] = useState("");
  useEffect(() => {
    document.title = "Produk | POS Sederhana";
  }, []);
  if (loading) return <p>Memuat produk...</p>;
  if (error) return <PesanError pesan={error} onUlang={muatUlang} />;
  const tampil = produk.filter((p) =>
    p.nama.toLowerCase().includes(cari.toLowerCase())
  );
  return (
    <div>
      <h2>Produk</h2>
      <input
        placeholder="Cari produk..."
        value={cari}
        onChange={(e) => setCari(e.target.value)}
      />
      {tampil.length === 0 && <p>Tidak ada produk yang cocok.</p>}
      {tampil.map((p) => (
        <div
          key={p.id}
          style={{ border: "1px solid #ccc", padding: 8, margin: "8px 0" }}
        >
          <strong>{p.nama}</strong> ({p.kategori}) - {rupiah(p.harga)}
          <br />
          {p.stok === 0 ? (
            <span style={{ color: "red", fontWeight: "bold" }}>Habis</span>
          ) : p.stok < 10 ? (
            <span style={{ color: "orange", fontWeight: "bold" }}>Sisa {p.stok}</span>
          ) : (
            <span>Stok: {p.stok}</span>
          )}{" "}
          <button onClick={() => tambah(p)} disabled={p.stok === 0}>
            Tambah ke Keranjang
          </button>
        </div>
      ))}
    </div>
  );
}

function Kasir() {
  const { keranjang, total, ubahQty, hapus, kosongkan } = useKeranjang();

  useEffect(() => {
    document.title = "Kasir | POS Sederhana";
  }, []);

  return (
    <div>
      <h2>Kasir</h2>

      {keranjang.length === 0 && (
        <p>
          Keranjang masih kosong. <Link to="/">Pilih produk</Link>
        </p>
      )}

      <ul>
        {keranjang.map((item) => (
          <li key={item.id}>
            {item.nama} x{" "}
            <input
              type="number"
              min="1"
              max={item.stok}
              value={item.qty}
              onChange={(e) => ubahQty(item.id, e.target.value)}
              style={{ width: 50 }}
            />{" "}
            = {rupiah(item.harga * item.qty)}{" "}
            <button onClick={() => hapus(item.id)}>Hapus</button>
          </li>
        ))}
      </ul>

      <button onClick={kosongkan} disabled={keranjang.length === 0}>
        Kosongkan Keranjang
      </button>

      <h3>Total: {rupiah(total)}</h3>
      <p>
        <em>Pembayaran akan dikirim ke API pada Pertemuan 13.</em>
      </p>
    </div>
  );
}

function Riwayat() {
  const { data: riwayat, loading, error, muatUlang } = useAmbilData("/transactions");

  useEffect(() => {
    document.title = "Riwayat | POS Sederhana";
  }, []);

  // Tantangan: Auto-refresh data setiap 10 detik
  useEffect(() => {
    const interval = setInterval(() => {
      muatUlang();
    }, 10000);

    // Fungsi pembersihan (cleanup) saat berpindah halaman
    return () => clearInterval(interval);
  }, [muatUlang]);

  if (loading) return <p>Memuat riwayat...</p>;
  if (error) return <PesanError pesan={error} onUlang={muatUlang} />;

  // Menghitung Total Pendapatan dari seluruh transaksi
  const totalPendapatan = riwayat.reduce((sum, t) => sum + t.total, 0);

  return (
    <div>
      <h2>Riwayat Transaksi</h2>
      
      {/* Informasi Total Pendapatan & Tombol Muat Ulang */}
      <div style={{ background: "#f9f9f9", padding: 10, marginBottom: 15, border: "1px solid #ddd" }}>
        <h3>Total Pendapatan: {rupiah(totalPendapatan)}</h3>
        <button onClick={muatUlang}>Muat Ulang Riwayat</button>
      </div>

      {riwayat.length === 0 && <p>Belum ada transaksi.</p>}
      {riwayat.map((t) => (
        <div
          key={t.id}
          style={{ border: "1px solid #ccc", padding: 8, margin: "8px 0" }}
        >
          <strong>{new Date(t.created_at).toLocaleString("id-ID")}</strong>
          <ul>
            {t.items.map((item) => (
              <li key={item.id}>
                {item.nama} x {item.qty} = {rupiah(item.subtotal)}
              </li>
            ))}
          </ul>
          <p>
            Total: {rupiah(t.total)} | Bayar: {rupiah(t.bayar)} | Kembalian:{" "}
            {rupiah(t.kembalian)}
          </p>
        </div>
      ))}
    </div>
  );
}

function TidakAda() {
  return (
    <div>
      <h2>404: Halaman tidak ditemukan</h2>
      <Link to="/">Kembali ke Produk</Link>
    </div>
  );
}

export default function App() {
  return (
    <KeranjangProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Produk />} />
            <Route path="kasir" element={<Kasir />} />
            <Route path="riwayat" element={<Riwayat />} />
            <Route path="*" element={<TidakAda />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </KeranjangProvider>
  );
}