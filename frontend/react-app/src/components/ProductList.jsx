import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import ProductCard from "./ProductCard";

export default function ProductList({ setStatus }) {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const firstSearchRun = useRef(true);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  const loadProducts = async (query = "") => {
    setLoading(true);
    try {
      const trimmed = query.trim();
      const next = await api.listProducts({ q: trimmed || undefined });
      setProducts(next);
      setStatus({ message: `Loaded ${next.length} products`, error: false });
    } catch (error) {
      setProducts([]);
      setStatus({ message: `Failed to load products: ${error.message}`, error: true });
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async () => {
    if (!uploadFile) {
      setStatus({ message: "Select an Excel file to upload", error: true });
      return;
    }
    setUploading(true);
    try {
      const result = await api.uploadProducts(uploadFile);
      const created = result?.created?.length ?? 0;
      const skipped = result?.skipped?.length ?? 0;
      const errors = result?.errors?.length ?? 0;
      setStatus({
        message: `Bulk upload complete: ${created} created, ${skipped} skipped, ${errors} errors`,
        error: errors > 0,
      });
      setUploadFile(null);
      await loadProducts(search);
    } catch (error) {
      setStatus({ message: `Bulk upload failed: ${error.message}`, error: true });
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  useEffect(() => {
    if (firstSearchRun.current) {
      firstSearchRun.current = false;
      return;
    }

    const id = setTimeout(() => {
      loadProducts(search);
    }, 350);

    return () => clearTimeout(id);
  }, [search]);

  return (
<section 
  className="panel" 
  style={{ height: "600px", overflowY: "auto" }}
>      <div className="panel-head"   style={{ display:"fixed" }}
>
        <div>
          <h2>Products</h2>
          <p className="muted">Search by name, SKU, or category.</p>
        </div>
        <div className="panel-actions">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search inventory"
          />
          <input
            className="file-input"
            type="file"
            accept=".xlsx,.xls"
            onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
          />
          <button className="btn ghost" type="button" onClick={handleUpload} disabled={uploading}>
            {uploading ? "Uploading..." : "Bulk Upload"}
          </button>
          <button className="btn ghost" type="button" onClick={() => loadProducts(search)}>
            Refresh
          </button>
        </div>
      </div>
      {loading ? <div>Loading products...</div> : null}
      {!loading && !products.length ? <div>No products found.</div> : null}
      <div className="grid">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} onStatus={setStatus} />
        ))}
      </div>
    </section>
  );
}
