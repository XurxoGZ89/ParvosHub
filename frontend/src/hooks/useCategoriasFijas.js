import { useCallback, useEffect, useState } from 'react';
import api from '../lib/api';
import { FIJAS_POR_DEFECTO, getCategoriasFijas, setCategoriasFijas } from '../config/categorias';

// Categorías que el usuario considera fijas (alquiler, recibos…). Se cargan del
// servidor y se aplican a todos los cálculos; `version` cambia al actualizarse
// para que las vistas recalculen.
const useCategoriasFijas = () => {
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let vivo = true;
    api.get('/api/user/categorias')
      .then(res => { if (vivo) { setCategoriasFijas(res.data?.fijas || FIJAS_POR_DEFECTO); setVersion(v => v + 1); } })
      .catch(() => { /* sin configuración: se usan las de por defecto */ });
    return () => { vivo = false; };
  }, []);

  const guardarFijas = useCallback(async (lista) => {
    await api.put('/api/user/categorias', { fijas: lista });
    setCategoriasFijas(lista);
    setVersion(v => v + 1);
  }, []);

  return { fijas: getCategoriasFijas(), version, guardarFijas };
};

export default useCategoriasFijas;
