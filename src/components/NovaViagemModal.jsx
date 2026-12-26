import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { useTrip } from '../contexts/TripContext';
import { buttonVariants, modalOverlayVariants, modalContentVariants } from '../utils/motionVariants';

const FORM_VAZIO = { name: '', destination: '', startDate: '', endDate: '' };

/**
 * Formulário de criação de viagem, usado por toda tela que oferece "Nova viagem".
 *
 * As datas seguem como string 'yyyy-MM-dd' (ver CLAUDE.md, item 2).
 * Ao criar, o TripContext já abre a viagem nova; as outras não são alteradas.
 */
const NovaViagemModal = ({ open, onClose, onCreated }) => {
  const { createTrip } = useTrip();
  const [form, setForm] = useState(FORM_VAZIO);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // O cleanup devolve o scroll mesmo se a página desmontar com o modal aberto
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const setField = (field) => (e) => setForm((atual) => ({ ...atual, [field]: e.target.value }));

  const handleClose = () => {
    if (saving) return;
    setError('');
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    const name = form.name.trim();
    const destination = form.destination.trim();
    if (!name || !destination) {
      setError('Preencha o nome e o destino da viagem');
      return;
    }

    setSaving(true);
    setError('');
    const result = await createTrip({
      name,
      destination,
      startDate: form.startDate,
      endDate: form.endDate
    });
    setSaving(false);

    if (!result.success) {
      setError('Erro ao criar viagem: ' + result.error);
      return;
    }

    setForm(FORM_VAZIO);
    onClose();
    onCreated?.(name);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-overlay"
          variants={modalOverlayVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={handleClose}
        >
          <motion.div
            className="modal-container"
            variants={modalContentVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            role="dialog"
            aria-modal="true"
            aria-labelledby="nova-viagem-titulo"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 id="nova-viagem-titulo" className="text-2xl font-bold text-dark">Criar Nova Viagem</h2>
              <motion.button
                type="button"
                onClick={handleClose}
                className="modal-close"
                aria-label="Fechar"
                whileHover={{ scale: 1.1, rotate: 90 }}
                whileTap={{ scale: 0.9 }}
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-4 md:p-6 overflow-y-auto">
              <div>
                <label htmlFor="nova-viagem-nome" className="block text-sm font-medium text-dark-100 mb-2">
                  Nome da Viagem *
                </label>
                <input
                  id="nova-viagem-nome"
                  type="text"
                  value={form.name}
                  onChange={setField('name')}
                  className="input"
                  placeholder="Ex: Viagem para Paris"
                  required
                />
              </div>

              <div>
                <label htmlFor="nova-viagem-destino" className="block text-sm font-medium text-dark-100 mb-2">
                  Destino *
                </label>
                <input
                  id="nova-viagem-destino"
                  type="text"
                  value={form.destination}
                  onChange={setField('destination')}
                  className="input"
                  placeholder="Ex: Paris, França"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="nova-viagem-inicio" className="block text-sm font-medium text-dark-100 mb-2">
                    Data de Início *
                  </label>
                  <input
                    id="nova-viagem-inicio"
                    type="date"
                    value={form.startDate}
                    onChange={setField('startDate')}
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="nova-viagem-fim" className="block text-sm font-medium text-dark-100 mb-2">
                    Data de Fim *
                  </label>
                  <input
                    id="nova-viagem-fim"
                    type="date"
                    value={form.endDate}
                    onChange={setField('endDate')}
                    className="input"
                    min={form.startDate}
                    required
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
                  {error}
                </p>
              )}

              <div className="flex gap-3 pt-4">
                <motion.button
                  type="button"
                  onClick={handleClose}
                  className="btn-outline flex-1"
                  variants={buttonVariants}
                  initial="rest"
                  whileHover="hover"
                  whileTap="tap"
                  disabled={saving}
                >
                  Cancelar
                </motion.button>
                <motion.button
                  type="submit"
                  className="btn-primary flex-1"
                  variants={buttonVariants}
                  initial="rest"
                  whileHover="hover"
                  whileTap="tap"
                  disabled={saving}
                >
                  {saving ? 'Criando...' : 'Criar Viagem'}
                </motion.button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default NovaViagemModal;
