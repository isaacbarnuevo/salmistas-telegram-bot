import React, { useState, useEffect } from 'react';
import { Calendar, Users, ChevronLeft, ChevronRight, Plus, Trash2, Shuffle, Save, X, Download, FileText, User, Printer, Bell, Send, MessageCircle, Check, AlertCircle } from 'lucide-react';

const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

// ⚠️ IMPORTANTE: Cambia esta URL cuando despliegues en Railway
const BACKEND_URL = 'https://tu-app.railway.app'; // Cambiar por tu URL de Railway

// Lista original de salmistas
const INITIAL_SALMISTAS = [
    { id: 1, name: 'Sara' },
    { id: 2, name: 'Dani' },
    { id: 3, name: 'Ana' },
    { id: 4, name: 'Arantxa' },
    { id: 5, name: 'Luca' },
    { id: 6, name: 'Marga' },
    { id: 7, name: 'Pablo' },
    { id: 8, name: 'Isaac B.' }
];

export default function App() {
    const [activeTab, setActiveTab] = useState('calendar');
    const [salmistas, setSalmistas] = useState(INITIAL_SALMISTAS);
    const [groups, setGroups] = useState({ A: [], B: [], C: [], D: [] });
    const [assignments, setAssignments] = useState({});
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [customEventText, setCustomEventText] = useState('');
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);
    const [syncStatus, setSyncStatus] = useState(null);
    const [showTelegramModal, setShowTelegramModal] = useState(false);

    // --- LÓGICA DE GRUPOS Y AUTORRELLENO ---

    const generateRandomGroupsAndSchedule = () => {
        const newGroups = { A: [], B: [], C: [], D: [] };
        const groupKeys = ['A', 'B', 'C', 'D'];

        const usageCount = {};
        salmistas.forEach(s => usageCount[s.id] = 0);

        groupKeys.forEach(groupKey => {
            const groupMembers = [];
            for (let i = 0; i < 3; i++) {
                const candidates = salmistas.filter(s => {
                    const alreadyInThisGroup = groupMembers.some(m => m.id === s.id);
                    const maxReached = usageCount[s.id] >= 2;
                    return !alreadyInThisGroup && !maxReached;
                });

                if (candidates.length > 0) {
                    const picked = candidates[Math.floor(Math.random() * candidates.length)];
                    groupMembers.push(picked);
                    usageCount[picked.id]++;
                }
            }
            newGroups[groupKey] = groupMembers;
        });

        setGroups(newGroups);

        const newAssignments = { ...assignments };
        let cycleIndex = 0;
        const startDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
        const endDate = new Date(startDate);
        endDate.setMonth(endDate.getMonth() + 6);

        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
            const dayOfWeek = d.getDay();

            if (dayOfWeek === 3 || dayOfWeek === 6) {
                const dateKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

                if (newAssignments[dateKey]?.type === 'special') {
                    continue;
                }

                newAssignments[dateKey] = {
                    type: 'group',
                    value: groupKeys[cycleIndex % 4]
                };
                cycleIndex++;
            }
        }

        setAssignments(newAssignments);
        alert("¡Grupos generados y calendario rellenado! Recuerda sincronizar con Telegram.");
    };

    useEffect(() => {
        if (groups.A.length === 0) {
            const newGroups = { A: [], B: [], C: [], D: [] };
            ['A', 'B', 'C', 'D'].forEach(key => {
                const shuffled = [...salmistas].sort(() => 0.5 - Math.random());
                newGroups[key] = shuffled.slice(0, 3);
            });
            setGroups(newGroups);
        }
    }, []);

    // --- SINCRONIZAR CON TELEGRAM ---

    const syncWithTelegram = async () => {
        setIsSyncing(true);
        setSyncStatus(null);

        try {
            const response = await fetch(`${BACKEND_URL}/api/sync`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    assignments,
                    groups
                })
            });

            const data = await response.json();

            if (response.ok) {
                setSyncStatus({ type: 'success', message: `✅ ${data.count} asignaciones sincronizadas` });
            } else {
                setSyncStatus({ type: 'error', message: data.error || 'Error al sincronizar' });
            }
        } catch (error) {
            console.error('Error sincronizando:', error);
            setSyncStatus({ type: 'error', message: 'No se pudo conectar con el servidor' });
        } finally {
            setIsSyncing(false);
        }
    };

    // --- EXPORTAR A PDF CON JSPDF ---
    const loadScript = (src) => {
        return new Promise((resolve, reject) => {
            if (document.querySelector(`script[src="${src}"]`)) {
                resolve();
                return;
            }
            const script = document.createElement('script');
            script.src = src;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    };

    const exportToPdf = async () => {
        setIsGeneratingPdf(true);
        try {
            await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
            await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.31/jspdf.plugin.autotable.min.js');

            const { jsPDF } = window.jspdf;
            const doc = new jsPDF();

            const sortedDates = Object.keys(assignments).sort((a, b) => {
                const partsA = a.split('-');
                const partsB = b.split('-');
                return new Date(partsA[0], partsA[1], partsA[2]) - new Date(partsB[0], partsB[1], partsB[2]);
            });

            let dateRangeString = "Sin fechas asignadas";
            if (sortedDates.length > 0) {
                const startParts = sortedDates[0].split('-');
                const endParts = sortedDates[sortedDates.length - 1].split('-');
                const startDate = new Date(startParts[0], startParts[1], startParts[2]);
                const endDate = new Date(endParts[0], endParts[1], endParts[2]);
                const options = { day: 'numeric', month: 'long', year: 'numeric' };
                dateRangeString = `${startDate.toLocaleDateString('es-ES', options)} — ${endDate.toLocaleDateString('es-ES', options)}`;
            }

            doc.setFontSize(22);
            doc.setTextColor(41, 128, 185);
            doc.text("Planificación de Salmistas", 14, 20);

            doc.setFontSize(11);
            doc.setTextColor(100);
            doc.text(`Periodo: ${dateRangeString}`, 14, 28);

            doc.setFontSize(14);
            doc.setTextColor(0);
            doc.text("Equipos Asignados", 14, 40);

            let yPos = 50;
            const groupKeys = ['A', 'B', 'C', 'D'];

            groupKeys.forEach((key, index) => {
                const xPos = 14 + (index * 45);

                doc.setFillColor(235, 245, 251);
                doc.rect(xPos, yPos, 40, 8, 'F');
                doc.setFontSize(12);
                doc.setFont(undefined, 'bold');
                doc.setTextColor(41, 128, 185);
                doc.text(`Grupo ${key}`, xPos + 2, yPos + 6);

                doc.setFontSize(10);
                doc.setFont(undefined, 'normal');
                doc.setTextColor(50);
                const members = groups[key] || [];
                members.forEach((m, i) => {
                    doc.text(`• ${m.name}`, xPos + 2, yPos + 14 + (i * 5));
                });
            });

            const tableBody = sortedDates.map(dateKey => {
                const item = assignments[dateKey];
                const [y, m, d] = dateKey.split('-');
                const dateObj = new Date(y, m, d);
                const dateStr = dateObj.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

                let tipo = '';
                let detalle = '';

                if (item.type === 'group') {
                    tipo = `Grupo ${item.value}`;
                    detalle = groups[item.value]?.map(p => p.name).join(', ') || '';
                } else {
                    tipo = 'Evento Especial';
                    detalle = item.value;
                }

                return [dateStr, tipo, detalle];
            });

            doc.autoTable({
                startY: 85,
                head: [['Fecha', 'Asignación', 'Detalles / Integrantes']],
                body: tableBody,
                theme: 'grid',
                headStyles: { fillColor: [41, 128, 185] },
                styles: { fontSize: 10, cellPadding: 3 },
                columnStyles: {
                    0: { cellWidth: 60 },
                    1: { cellWidth: 40 },
                    2: { cellWidth: 'auto' }
                },
                alternateRowStyles: { fillColor: [248, 251, 254] }
            });

            doc.save(`planificacion_salmistas_${new Date().toISOString().slice(0, 10)}.pdf`);

        } catch (error) {
            console.error("Error generando PDF:", error);
            alert("Hubo un error al generar el PDF. Por favor intenta de nuevo.");
        } finally {
            setIsGeneratingPdf(false);
        }
    };

    // --- EXPORTAR A ICS (Calendario) ---
    const exportToICS = () => {
        let icsContent = "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//GestorSalmistas//ES\nCALSCALE:GREGORIAN\nMETHOD:PUBLISH\n";

        Object.entries(assignments).forEach(([dateKey, item]) => {
            const [year, month, day] = dateKey.split('-').map(Number);

            const yStr = year;
            const mStr = (month + 1).toString().padStart(2, '0');
            const dStr = day.toString().padStart(2, '0');
            const dateStr = `${yStr}${mStr}${dStr}`;

            let title = "";
            let desc = "";

            if (item.type === 'group') {
                const memberNames = groups[item.value]?.map(m => m.name).join(', ');
                title = `Salmistas: Grupo ${item.value}`;
                desc = `Turno de alabanza.\\nIntegrantes: ${memberNames}`;
            } else {
                title = `Salmistas: ${item.value}`;
                desc = `Evento especial de alabanza: ${item.value}`;
            }

            icsContent += "BEGIN:VEVENT\n";
            icsContent += `DTSTART;VALUE=DATE:${dateStr}\n`;

            const nextDay = new Date(year, month, day + 1);
            const nyStr = nextDay.getFullYear();
            const nmStr = (nextDay.getMonth() + 1).toString().padStart(2, '0');
            const ndStr = nextDay.getDate().toString().padStart(2, '0');

            icsContent += `DTEND;VALUE=DATE:${nyStr}${nmStr}${ndStr}\n`;
            icsContent += `SUMMARY:${title}\n`;
            icsContent += `DESCRIPTION:${desc}\n`;
            icsContent += "STATUS:CONFIRMED\n";
            icsContent += "BEGIN:VALARM\nTRIGGER:-PT15H\nDESCRIPTION:Recordatorio Salmistas\nACTION:DISPLAY\nEND:VALARM\n";
            icsContent += "END:VEVENT\n";
        });

        icsContent += "END:VCALENDAR";

        const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', 'calendario_salmistas.ics');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // --- UI HELPERS ---
    const handlePrevRange = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
    const handleNextRange = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));

    const handleDayClick = (year, month, day) => {
        const dateKey = `${year}-${month}-${day}`;
        setSelectedDate(dateKey);
        const existing = assignments[dateKey];
        if (existing && existing.type === 'special') {
            setCustomEventText(existing.value);
        } else {
            setCustomEventText('');
        }
        setIsModalOpen(true);
    };

    const saveAssignment = (type, value) => {
        setAssignments(prev => ({ ...prev, [selectedDate]: { type, value } }));
        setIsModalOpen(false);
    };

    const removeAssignment = () => {
        const newAssignments = { ...assignments };
        delete newAssignments[selectedDate];
        setAssignments(newAssignments);
        setIsModalOpen(false);
    };

    const [newName, setNewName] = useState('');
    const addSalmista = () => {
        if (newName.trim() === '') return;
        const newId = Math.max(...salmistas.map(s => s.id), 0) + 1;
        setSalmistas([...salmistas, { id: newId, name: newName }]);
        setNewName('');
    };
    const removeSalmista = (id) => setSalmistas(salmistas.filter(s => s.id !== id));

    // --- RENDER MES ---
    const renderSingleMonth = (offset) => {
        const viewDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + offset, 1);
        const year = viewDate.getFullYear();
        const month = viewDate.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const firstDay = new Date(year, month, 1).getDay();

        const days = [];
        for (let i = 0; i < firstDay; i++) {
            days.push(<div key={`empty-${month}-${i}`} className="h-20 bg-gray-50/30 border-r border-b border-gray-100"></div>);
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const dateKey = `${year}-${month}-${day}`;
            const assignment = assignments[dateKey];
            const currentDayOfWeek = new Date(year, month, day).getDay();
            const isServiceDay = currentDayOfWeek === 3 || currentDayOfWeek === 6;

            let bgColor = 'bg-white';
            if (isServiceDay) bgColor = 'bg-blue-50/40';
            if (assignment?.type === 'special') bgColor = 'bg-amber-50';

            days.push(
                <div
                    key={`${year}-${month}-${day}`}
                    onClick={() => handleDayClick(year, month, day)}
                    className={`h-20 border-r border-b border-gray-100 p-1 relative cursor-pointer hover:bg-gray-100 transition-colors ${bgColor}`}
                >
                    <span className={`text-xs font-bold ${isServiceDay ? 'text-blue-600' : 'text-gray-400'}`}>{day}</span>

                    {assignment && (
                        <div className={`mt-1 p-1 rounded-[4px] text-[10px] leading-tight font-bold shadow-sm truncate
              ${assignment.type === 'group' ? 'bg-blue-600 text-white' : 'bg-amber-500 text-white'}
            `}>
                            {assignment.type === 'group' ? `Grupo ${assignment.value}` : assignment.value}
                        </div>
                    )}
                </div>
            );
        }

        return (
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col h-full">
                <div className="bg-gray-50 p-2 text-center border-b border-gray-100 font-bold text-slate-700">
                    {MONTHS[month]} <span className="text-gray-400 text-sm font-normal">{year}</span>
                </div>
                <div className="grid grid-cols-7 bg-gray-100 border-b border-gray-200">
                    {WEEKDAYS.map(d => (
                        <div key={d} className="py-1 text-center text-[10px] font-bold text-gray-500 uppercase">{d}</div>
                    ))}
                </div>
                <div className="grid grid-cols-7 flex-1 auto-rows-fr">
                    {days}
                </div>
            </div>
        );
    };

    return (
        <div className="flex flex-col h-screen bg-gray-100 font-sans text-slate-800">
            <header className="bg-white border-b border-gray-200 px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
                <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <Calendar className="text-blue-600 w-6 h-6" />
                    <span className="hidden sm:inline">Gestor de Salmistas</span>
                </h1>
                <div className="flex bg-gray-100 rounded-lg p-1">
                    <button onClick={() => setActiveTab('calendar')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${activeTab === 'calendar' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}>Calendario</button>
                    <button onClick={() => setActiveTab('groups')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${activeTab === 'groups' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}>Grupos</button>
                    <button onClick={() => setActiveTab('settings')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${activeTab === 'settings' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500'}`}>Nombres</button>
                </div>

                <div className="flex items-center gap-2 ml-auto sm:ml-0">
                    {/* BOTÓN SINCRONIZAR TELEGRAM */}
                    <button
                        onClick={() => setShowTelegramModal(true)}
                        className="flex items-center gap-2 bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium transition-all shadow-sm"
                        title="Configurar notificaciones Telegram"
                    >
                        <MessageCircle className="w-4 h-4" /> <span className="hidden sm:inline">Telegram</span>
                    </button>

                    <button
                        onClick={exportToICS}
                        className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-sm font-medium transition-colors shadow-sm"
                        title="Descargar archivo .ics"
                    >
                        <Download className="w-4 h-4" /> <span className="hidden sm:inline">.ics</span>
                    </button>

                    <button
                        onClick={exportToPdf}
                        disabled={isGeneratingPdf}
                        className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-70 text-white px-3 py-1.5 rounded-lg text-sm font-medium transition-colors shadow-sm"
                        title="Descargar PDF generado"
                    >
                        {isGeneratingPdf ? (
                            <>Generando...</>
                        ) : (
                            <>
                                <Printer className="w-4 h-4" /> <span className="hidden sm:inline">PDF</span>
                            </>
                        )}
                    </button>
                </div>
            </header>

            <main className="flex-1 overflow-y-auto p-4 w-full max-w-7xl mx-auto">
                {activeTab === 'calendar' && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between bg-white p-2 rounded-lg shadow-sm border border-gray-200">
                            <button onClick={handlePrevRange} className="p-2 hover:bg-gray-100 rounded-full"><ChevronLeft className="w-5 h-5 text-gray-600" /></button>
                            <div className="text-sm font-medium text-gray-500">Vista Trimestral</div>
                            <button onClick={handleNextRange} className="p-2 hover:bg-gray-100 rounded-full"><ChevronRight className="w-5 h-5 text-gray-600" /></button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {renderSingleMonth(0)}
                            {renderSingleMonth(1)}
                            {renderSingleMonth(2)}
                        </div>
                    </div>
                )}

                {activeTab === 'groups' && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl p-6 text-white shadow-lg flex flex-col md:flex-row items-center justify-between gap-6">
                            <div>
                                <h2 className="text-xl font-bold flex items-center gap-2">
                                    <Shuffle className="w-5 h-5" /> Generador Inteligente (Máx 2)
                                </h2>
                                <p className="text-blue-100 text-sm mt-1 max-w-md">
                                    Crea grupos de 3 personas. Cada salmista puede ser asignado a un <strong>máximo de 2 grupos</strong>.
                                </p>
                            </div>
                            <button onClick={generateRandomGroupsAndSchedule} className="bg-white text-blue-600 hover:bg-blue-50 px-6 py-3 rounded-lg font-bold shadow-md transition-transform active:scale-95 whitespace-nowrap">
                                Generar y Rellenar
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            {Object.entries(groups).map(([groupName, members]) => (
                                <div key={groupName} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                                    <div className="bg-slate-800 text-white p-3 text-center font-bold text-lg border-b border-slate-700">Grupo {groupName}</div>
                                    <div className="p-4 space-y-2 flex-1 bg-slate-50">
                                        {members.length > 0 ? (
                                            members.map((member, idx) => (
                                                <div key={`${member.id}-${idx}`} className="flex items-center gap-3 p-2 bg-white rounded-lg border border-gray-200 shadow-sm">
                                                    <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs shadow-inner">
                                                        {member.name.substring(0, 2).toUpperCase()}
                                                    </div>
                                                    <span className="font-medium text-slate-700">{member.name}</span>
                                                </div>
                                            ))
                                        ) : <p className="text-gray-400 text-center italic text-sm mt-4">Sin miembros</p>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {activeTab === 'settings' && (
                    <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in zoom-in duration-300">
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                            <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2"><Users className="w-5 h-5 text-blue-600" /> Lista de Salmistas</h2>
                            <div className="flex gap-2 mb-6">
                                <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nuevo nombre..." className="flex-1 border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 outline-none" onKeyDown={(e) => e.key === 'Enter' && addSalmista()} />
                                <button onClick={addSalmista} className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-medium flex items-center gap-2"><Plus className="w-5 h-5" /> Añadir</button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {salmistas.map(salmista => (
                                    <div key={salmista.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100 hover:border-blue-200 transition-colors group">
                                        <span className="font-medium text-slate-700 pl-2">{salmista.name}</span>
                                        <button onClick={() => removeSalmista(salmista.id)} className="text-gray-400 hover:text-red-500 p-1.5 rounded-full hover:bg-red-50 transition-colors"><Trash2 className="w-4 h-4" /></button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </main>

            {/* Modal de Asignación */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in duration-200">
                        <div className="bg-gray-50 px-6 py-4 border-b border-gray-100 flex justify-between items-center">
                            <h3 className="font-bold text-slate-800">Detalles del Día</h3>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
                        </div>

                        <div className="p-6 space-y-4">
                            <div className="text-center mb-4">
                                <span className="text-sm text-gray-500 bg-gray-100 px-3 py-1 rounded-full font-medium">
                                    {selectedDate && new Date(selectedDate.split('-')[0], selectedDate.split('-')[1], selectedDate.split('-')[2]).toLocaleDateString('es-ES', { dateStyle: 'full' })}
                                </span>
                            </div>

                            {assignments[selectedDate]?.type === 'group' && (
                                <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 mb-4">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-bold text-blue-400 uppercase tracking-wider">Turno Asignado</span>
                                        <span className="bg-blue-600 text-white text-xs font-bold px-2 py-0.5 rounded">Grupo {assignments[selectedDate].value}</span>
                                    </div>
                                    <div className="space-y-2">
                                        {groups[assignments[selectedDate].value]?.map((m, idx) => (
                                            <div key={idx} className="flex items-center gap-2">
                                                <User className="w-4 h-4 text-blue-400" />
                                                <span className="text-blue-900 font-medium text-sm">{m.name}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {assignments[selectedDate]?.type === 'special' && (
                                <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 mb-4">
                                    <span className="text-xs font-bold text-amber-400 uppercase tracking-wider block mb-1">Evento Especial</span>
                                    <p className="text-amber-800 font-bold text-lg">{assignments[selectedDate].value}</p>
                                </div>
                            )}

                            <div className="relative my-4">
                                <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-200"></div></div>
                                <div className="relative flex justify-center"><span className="bg-white px-2 text-xs text-gray-400 uppercase">Cambiar Asignación</span></div>
                            </div>

                            <div className="grid grid-cols-4 gap-3">
                                {['A', 'B', 'C', 'D'].map(group => (
                                    <button
                                        key={group}
                                        onClick={() => saveAssignment('group', group)}
                                        className={`aspect-square rounded-xl font-bold text-xl transition-all border shadow-sm flex flex-col items-center justify-center
                      ${assignments[selectedDate]?.value === group && assignments[selectedDate]?.type === 'group'
                                                ? 'bg-blue-600 text-white border-blue-600 ring-2 ring-blue-200'
                                                : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300 hover:text-blue-600'
                                            }
                    `}
                                    >
                                        {group}
                                    </button>
                                ))}
                            </div>

                            <div className="flex gap-2 mt-4">
                                <input
                                    type="text"
                                    placeholder="Evento especial..."
                                    value={customEventText}
                                    onChange={(e) => setCustomEventText(e.target.value)}
                                    className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none"
                                />
                                <button
                                    onClick={() => { if (customEventText) saveAssignment('special', customEventText); }}
                                    disabled={!customEventText}
                                    className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white p-2 rounded-lg transition-colors"
                                >
                                    <Save className="w-5 h-5" />
                                </button>
                            </div>

                            {assignments[selectedDate] && (
                                <button
                                    onClick={removeAssignment}
                                    className="w-full mt-2 py-2 text-red-400 text-xs font-medium hover:text-red-600 transition-colors flex items-center justify-center gap-1"
                                >
                                    <Trash2 className="w-3 h-3" /> Borrar asignación
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Telegram */}
            {showTelegramModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200">
                        <div className="bg-gradient-to-r from-blue-500 to-cyan-500 px-6 py-4 flex justify-between items-center">
                            <h3 className="font-bold text-white flex items-center gap-2">
                                <MessageCircle className="w-5 h-5" /> Notificaciones Telegram
                            </h3>
                            <button onClick={() => setShowTelegramModal(false)} className="text-white/80 hover:text-white"><X className="w-5 h-5" /></button>
                        </div>

                        <div className="p-6 space-y-6">
                            {/* Paso 1: Instrucciones para salmistas */}
                            <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
                                <h4 className="font-bold text-blue-900 mb-2 flex items-center gap-2">
                                    <span className="w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs">1</span>
                                    Cada salmista debe registrarse
                                </h4>
                                <ol className="text-sm text-blue-800 space-y-1 ml-8 list-decimal">
                                    <li>Abre Telegram y busca: <code className="bg-blue-100 px-1 rounded">@salmistas_aviso_bot</code></li>
                                    <li>Pulsa "Iniciar" o envía <code className="bg-blue-100 px-1 rounded">/start</code></li>
                                    <li>Escribe: <code className="bg-blue-100 px-1 rounded">/registrar TuNombre</code></li>
                                    <li>Ejemplo: <code className="bg-blue-100 px-1 rounded">/registrar Sara</code></li>
                                </ol>
                            </div>

                            {/* Paso 2: Sincronizar */}
                            <div className="bg-green-50 border border-green-100 rounded-xl p-4">
                                <h4 className="font-bold text-green-900 mb-2 flex items-center gap-2">
                                    <span className="w-6 h-6 bg-green-600 text-white rounded-full flex items-center justify-center text-xs">2</span>
                                    Sincroniza el calendario
                                </h4>
                                <p className="text-sm text-green-800 ml-8 mb-3">
                                    Después de generar los grupos, pulsa el botón para enviar las asignaciones al servidor.
                                </p>

                                <button
                                    onClick={syncWithTelegram}
                                    disabled={isSyncing}
                                    className="w-full bg-green-600 hover:bg-green-700 disabled:opacity-70 text-white py-3 rounded-lg font-bold flex items-center justify-center gap-2 transition-all"
                                >
                                    {isSyncing ? (
                                        <>
                                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                            Sincronizando...
                                        </>
                                    ) : (
                                        <>
                                            <Send className="w-5 h-5" /> Sincronizar Asignaciones
                                        </>
                                    )}
                                </button>

                                {syncStatus && (
                                    <div className={`mt-3 p-3 rounded-lg flex items-center gap-2 text-sm ${syncStatus.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                                        }`}>
                                        {syncStatus.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                                        {syncStatus.message}
                                    </div>
                                )}
                            </div>

                            {/* Info */}
                            <div className="bg-gray-50 rounded-xl p-4 text-sm text-gray-600">
                                <p className="flex items-start gap-2">
                                    <Bell className="w-4 h-4 mt-0.5 text-gray-400" />
                                    <span>
                                        Los salmistas recibirán un mensaje de Telegram a las <strong>8:00 AM</strong> el mismo día que les toque, con botones para confirmar o avisar si no pueden.
                                    </span>
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
