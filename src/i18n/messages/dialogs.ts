import { defineMessages } from "../catalog";

/** The delete confirmation, the Files dialog and file lists. */
export const dialogs = defineMessages(
  {
    "dialogs.cancel": "Cancel",
    "dialogs.close": "Close",
    "dialogs.workspace.offer": "Move this Codex workspace to the Trash",
    "dialogs.workspace.note":
      "The whole folder, including generated and personal files, will be moved after the session is deleted.",
    "dialogs.workspace.orphans": "Orphaned Codex workspaces",
    "dialogs.workspace.orphansCount": "Orphaned Codex workspaces ({count})",
    "dialogs.cleanup.button": "Cleanup ▾",
    "dialogs.workspace.empty":
      "No orphaned Codex workspaces could be verified.",
    "dialogs.workspace.orphanNote":
      "Codex recorded these folders, but no saved session currently uses them. Select the folders you want to move to the Trash, including their contents.",
    "dialogs.workspace.trashed": "Workspace moved to the Trash.",
    "dialogs.workspace.kept": "Workspace kept. {reason}",
    "dialogs.workspace.trashedCount":
      "Moved Codex workspaces to the Trash ({count}).",
    "dialogs.working": "Working…",
    "dialogs.delete.progress": "Delete progress",
    "dialogs.delete.titleTrash": {
      one: "Move {count} session to the Trash?",
      other: "Move {count} sessions to the Trash?",
    },
    "dialogs.delete.titleDelete": {
      one: "Delete {count} session?",
      other: "Delete {count} sessions?",
    },
    "dialogs.delete.trashNote": {
      one: "{count} session will be moved to the system Trash. You can restore them from there.",
      other:
        "{count} sessions will be moved to the system Trash. You can restore them from there.",
    },
    "dialogs.delete.permanentNote": {
      one: "{count} session will be {permanently} by the agent's own command and can't be restored.",
      other:
        "{count} sessions will be {permanently} by the agent's own command and can't be restored.",
    },
    "dialogs.delete.permanently": "permanently deleted",
    "dialogs.delete.permanentBadge": "Permanent",
    "dialogs.delete.memoryHeading": "Project memory",
    "dialogs.delete.memoryOffer": {
      one: "Also move {agent}'s memory for {path} to the Trash ({count} file)",
      other:
        "Also move {agent}'s memory for {path} to the Trash ({count} files)",
    },
    "dialogs.delete.memoryProjectGone":
      "Its project folder no longer exists, and this deletes the project's last session.",
    "dialogs.delete.memoryProjectExists":
      "This deletes the project's last session, but {agent} would still use this memory the next time you work there.",
    "dialogs.delete.purgeHeading": "Project data",
    "dialogs.delete.purgeOffer": "Also purge {agent}'s data for {path}",
    "dialogs.delete.purgeNote":
      "Runs after the sessions are deleted, and only if none are left in the project. It permanently deletes the project's memory, its prompts in {agent}'s prompt history and its settings entry (trust, allowed tools, MCP servers).",
    "dialogs.delete.skipped": "Skipped ({count})",
    "dialogs.delete.confirmDelete": "Delete",
    "dialogs.delete.confirmTrash": "Move to Trash",
    "dialogs.delete.permanentFilesystemChoice":
      "Delete session files permanently",
    "dialogs.delete.permanentFilesystemWarning":
      "The listed session files and folders will be permanently deleted. This can’t be undone.",
    "dialogs.delete.confirmPermanent": "Delete permanently",
    "dialogs.files.databaseNote":
      "{agent} keeps all sessions in one shared database, so this session has no files of its own. Deleting it removes its rows through {agent}'s own command; the database file stays.",
    "dialogs.files.missing": "missing",
    "dialogs.files.showInFolder": "Show in folder",
    "dialogs.legacy.button": "Legacy data ({count})",
    "dialogs.legacy.title": "Legacy agent data",
    "dialogs.legacy.note": "Select the legacy data you want to remove.",
    "dialogs.legacy.empty": "No legacy agent data was found.",
    "dialogs.legacy.meta": {
      one: "{size} · {count} file",
      other: "{size} · {count} files",
    },
    "dialogs.legacy.running":
      "Modified recently — wait a few minutes before deleting.",
    "dialogs.legacy.permanentChoice": "Delete selected data permanently",
    "dialogs.legacy.permanentWarning":
      "The selected data will be permanently deleted. This can’t be undone.",
    "dialogs.legacy.trashed": "Folder moved to the Trash.",
    "dialogs.legacy.deleted": "Folder permanently deleted.",
    "dialogs.legacy.kept": "Folder kept. {reason}",
    "dialogs.legacy.workspaceNote":
      "Quit the IDE before removing these chats. Marduk removes the AI Assistant chat history from this file. In Trash mode it saves a copy of the original XML in the Trash.",
    "dialogs.legacy.workspaceTrashed":
      "Chats removed. The original XML is in the Trash.",
    "dialogs.legacy.workspaceDeleted": "Chats permanently removed.",
    "dialogs.legacy.workspaceKept": "Chats kept. {reason}",
    "dialogs.legacy.reason.antigravity-ide":
      "Antigravity 2 migrated these conversations into ~/.gemini/antigravity and no longer reads this folder.",
    "dialogs.legacy.reason.gemini-cli":
      "Gemini CLI consumer access ended in June 2026. Only remove this if you no longer use Gemini CLI with Enterprise or a paid API key.",
    "dialogs.legacy.reason.jetbrains-ai-assistant":
      "JetBrains AI Assistant is being replaced by JetBrains Air. Only the event log folder is removed; IDE workspace XML files are left untouched.",
  },
  {
    es: {
      "dialogs.cancel": "Cancelar",
      "dialogs.close": "Cerrar",
      "dialogs.workspace.offer":
        "Mover este espacio de trabajo de Codex a la papelera",
      "dialogs.workspace.note":
        "La carpeta entera, incluidos los archivos generados y personales, se moverá después de eliminar la sesión.",
      "dialogs.workspace.orphans": "Espacios de trabajo huérfanos de Codex",
      "dialogs.workspace.orphansCount":
        "Espacios de trabajo huérfanos de Codex ({count})",
      "dialogs.cleanup.button": "Limpieza ▾",
      "dialogs.workspace.empty":
        "No se pudo verificar ningún espacio de trabajo huérfano de Codex.",
      "dialogs.workspace.orphanNote":
        "Codex registró estas carpetas, pero ninguna sesión guardada las usa. Selecciona las carpetas que quieras mover a la papelera con su contenido.",
      "dialogs.workspace.trashed": "Espacio de trabajo movido a la papelera.",
      "dialogs.workspace.kept": "Se conservó el espacio de trabajo. {reason}",
      "dialogs.workspace.trashedCount":
        "Espacios de trabajo de Codex movidos a la papelera ({count}).",
      "dialogs.working": "Procesando…",
      "dialogs.delete.progress": "Progreso de la eliminación",
      "dialogs.delete.titleTrash": {
        one: "¿Mover {count} sesión a la Papelera?",
        other: "¿Mover {count} sesiones a la Papelera?",
      },
      "dialogs.delete.titleDelete": {
        one: "¿Eliminar {count} sesión?",
        other: "¿Eliminar {count} sesiones?",
      },
      "dialogs.delete.trashNote": {
        one: "{count} sesión se moverá a la Papelera del sistema. Puedes restaurarla desde allí.",
        other:
          "{count} sesiones se moverán a la Papelera del sistema. Puedes restaurarlas desde allí.",
      },
      "dialogs.delete.permanentNote": {
        one: "{count} sesión se va a {permanently} con el propio comando del agente y no se podrá restaurar.",
        other:
          "{count} sesiones se van a {permanently} con el propio comando del agente y no se podrán restaurar.",
      },
      "dialogs.delete.permanently": "eliminar permanentemente",
      "dialogs.delete.permanentBadge": "Permanente",
      "dialogs.delete.memoryHeading": "Memoria del proyecto",
      "dialogs.delete.memoryOffer": {
        one: "Mover también la memoria de {agent} para {path} a la Papelera ({count} archivo)",
        other:
          "Mover también la memoria de {agent} para {path} a la Papelera ({count} archivos)",
      },
      "dialogs.delete.memoryProjectGone":
        "La carpeta del proyecto ya no existe, y esto elimina la última sesión del proyecto.",
      "dialogs.delete.memoryProjectExists":
        "Esto elimina la última sesión del proyecto, pero {agent} seguiría usando esta memoria la próxima vez que trabajes allí.",
      "dialogs.delete.purgeHeading": "Datos del proyecto",
      "dialogs.delete.purgeOffer":
        "Purgar también los datos de {agent} para {path}",
      "dialogs.delete.purgeNote":
        "Se ejecuta después de eliminar las sesiones y solo si no queda ninguna en el proyecto. Elimina de forma permanente la memoria del proyecto, sus prompts en el historial de {agent} y su entrada de configuración (confianza, herramientas permitidas, servidores MCP).",
      "dialogs.delete.skipped": "Omitidas ({count})",
      "dialogs.delete.confirmDelete": "Eliminar",
      "dialogs.delete.confirmTrash": "Mover a la Papelera",
      "dialogs.delete.permanentFilesystemChoice":
        "Eliminar permanentemente los archivos de sesión",
      "dialogs.delete.permanentFilesystemWarning":
        "Los archivos y carpetas de sesión de la lista se eliminarán permanentemente. Esta acción no se puede deshacer.",
      "dialogs.delete.confirmPermanent": "Eliminar permanentemente",
      "dialogs.files.databaseNote":
        "{agent} guarda todas las sesiones en una base de datos compartida, así que esta sesión no tiene archivos propios. Al eliminarla, sus filas se borran con el propio comando de {agent}; el archivo de la base de datos se conserva.",
      "dialogs.files.missing": "no existe",
      "dialogs.files.showInFolder": "Mostrar en la carpeta",
      "dialogs.legacy.button": "Datos heredados ({count})",
      "dialogs.legacy.title": "Datos de agentes heredados",
      "dialogs.legacy.note":
        "Selecciona los datos heredados que quieras eliminar.",
      "dialogs.legacy.empty": "No se encontraron datos de agentes heredados.",
      "dialogs.legacy.meta": {
        one: "{size} · {count} archivo",
        other: "{size} · {count} archivos",
      },
      "dialogs.legacy.running":
        "Modificada hace poco — espera unos minutos antes de eliminarla.",
      "dialogs.legacy.permanentChoice":
        "Eliminar permanentemente los datos seleccionados",
      "dialogs.legacy.permanentWarning":
        "Los datos seleccionados se eliminarán permanentemente. Esta acción no se puede deshacer.",
      "dialogs.legacy.trashed": "Carpeta movida a la papelera.",
      "dialogs.legacy.deleted": "Carpeta eliminada permanentemente.",
      "dialogs.legacy.kept": "Se conservó la carpeta. {reason}",
      "dialogs.legacy.workspaceNote":
        "Cierra el IDE antes de eliminar estos chats. Marduk elimina el historial de AI Assistant de este archivo. En el modo de papelera, guarda allí una copia del XML original.",
      "dialogs.legacy.workspaceTrashed":
        "Chats eliminados. El XML original está en la papelera.",
      "dialogs.legacy.workspaceDeleted": "Chats eliminados permanentemente.",
      "dialogs.legacy.workspaceKept": "Se conservaron los chats. {reason}",
      "dialogs.legacy.reason.antigravity-ide":
        "Antigravity 2 migró estas conversaciones a ~/.gemini/antigravity y ya no lee esta carpeta.",
      "dialogs.legacy.reason.gemini-cli":
        "El acceso de consumo a Gemini CLI terminó en junio de 2026. Elimínala solo si ya no usas Gemini CLI con Enterprise o una clave de API de pago.",
      "dialogs.legacy.reason.jetbrains-ai-assistant":
        "JetBrains AI Assistant está siendo reemplazado por JetBrains Air. Solo se elimina la carpeta de registros de eventos; los archivos XML del espacio de trabajo del IDE no se tocan.",
    },
    "pt-BR": {
      "dialogs.cancel": "Cancelar",
      "dialogs.close": "Fechar",
      "dialogs.workspace.offer":
        "Mover este espaço de trabalho do Codex para a Lixeira",
      "dialogs.workspace.note":
        "A pasta inteira, incluindo arquivos gerados e pessoais, será movida após a exclusão da sessão.",
      "dialogs.workspace.orphans": "Espaços de trabalho órfãos do Codex",
      "dialogs.workspace.orphansCount":
        "Espaços de trabalho órfãos do Codex ({count})",
      "dialogs.cleanup.button": "Limpeza ▾",
      "dialogs.workspace.empty":
        "Não foi possível verificar espaços de trabalho órfãos do Codex.",
      "dialogs.workspace.orphanNote":
        "O Codex registrou estas pastas, mas nenhuma sessão salva as utiliza. Selecione as pastas que deseja mover para a Lixeira com seu conteúdo.",
      "dialogs.workspace.trashed": "Espaço de trabalho movido para a Lixeira.",
      "dialogs.workspace.kept": "Espaço de trabalho mantido. {reason}",
      "dialogs.workspace.trashedCount":
        "Espaços de trabalho do Codex movidos para a Lixeira ({count}).",
      "dialogs.working": "Processando…",
      "dialogs.delete.progress": "Progresso da exclusão",
      "dialogs.delete.titleTrash": {
        one: "Mover {count} sessão para a Lixeira?",
        other: "Mover {count} sessões para a Lixeira?",
      },
      "dialogs.delete.titleDelete": {
        one: "Excluir {count} sessão?",
        other: "Excluir {count} sessões?",
      },
      "dialogs.delete.trashNote": {
        one: "{count} sessão será movida para a Lixeira do sistema. Você pode restaurá-la de lá.",
        other:
          "{count} sessões serão movidas para a Lixeira do sistema. Você pode restaurá-las de lá.",
      },
      "dialogs.delete.permanentNote": {
        one: "{count} sessão será {permanently} pelo próprio comando do agente e não poderá ser restaurada.",
        other:
          "{count} sessões serão {permanently} pelo próprio comando do agente e não poderão ser restauradas.",
      },
      "dialogs.delete.permanently": "excluída permanentemente",
      "dialogs.delete.permanentBadge": "Permanente",
      "dialogs.delete.memoryHeading": "Memória do projeto",
      "dialogs.delete.memoryOffer": {
        one: "Mover também a memória do {agent} para {path} para a Lixeira ({count} arquivo)",
        other:
          "Mover também a memória do {agent} para {path} para a Lixeira ({count} arquivos)",
      },
      "dialogs.delete.memoryProjectGone":
        "A pasta do projeto não existe mais, e isto exclui a última sessão do projeto.",
      "dialogs.delete.memoryProjectExists":
        "Isto exclui a última sessão do projeto, mas o {agent} ainda usaria esta memória na próxima vez que você trabalhar nele.",
      "dialogs.delete.purgeHeading": "Dados do projeto",
      "dialogs.delete.purgeOffer":
        "Também limpar os dados do {agent} para {path}",
      "dialogs.delete.purgeNote":
        "É executado depois que as sessões são excluídas e só se nenhuma restar no projeto. Exclui permanentemente a memória do projeto, seus prompts no histórico do {agent} e sua entrada nas configurações (confiança, ferramentas permitidas, servidores MCP).",
      "dialogs.delete.skipped": "Ignoradas ({count})",
      "dialogs.delete.confirmDelete": "Excluir",
      "dialogs.delete.confirmTrash": "Mover para a Lixeira",
      "dialogs.delete.permanentFilesystemChoice":
        "Excluir permanentemente os arquivos da sessão",
      "dialogs.delete.permanentFilesystemWarning":
        "Os arquivos e as pastas de sessão listados serão excluídos permanentemente. Essa ação não pode ser desfeita.",
      "dialogs.delete.confirmPermanent": "Excluir permanentemente",
      "dialogs.files.databaseNote":
        "O {agent} guarda todas as sessões em um único banco de dados compartilhado, então esta sessão não tem arquivos próprios. Excluí-la remove as linhas dela pelo próprio comando do {agent}; o arquivo do banco de dados continua.",
      "dialogs.files.missing": "ausente",
      "dialogs.files.showInFolder": "Mostrar na pasta",
      "dialogs.legacy.button": "Dados legados ({count})",
      "dialogs.legacy.title": "Dados de agentes legados",
      "dialogs.legacy.note": "Selecione os dados legados que deseja remover.",
      "dialogs.legacy.empty": "Nenhum dado de agente legado foi encontrado.",
      "dialogs.legacy.meta": {
        one: "{size} · {count} arquivo",
        other: "{size} · {count} arquivos",
      },
      "dialogs.legacy.running":
        "Modificada recentemente — aguarde alguns minutos antes de excluir.",
      "dialogs.legacy.permanentChoice":
        "Excluir permanentemente os dados selecionados",
      "dialogs.legacy.permanentWarning":
        "Os dados selecionados serão excluídos permanentemente. Isso não pode ser desfeito.",
      "dialogs.legacy.trashed": "Pasta movida para a Lixeira.",
      "dialogs.legacy.deleted": "Pasta excluída permanentemente.",
      "dialogs.legacy.kept": "Pasta mantida. {reason}",
      "dialogs.legacy.workspaceNote":
        "Feche a IDE antes de remover estas conversas. O Marduk remove o histórico do AI Assistant deste arquivo. No modo Lixeira, uma cópia do XML original é enviada para a Lixeira.",
      "dialogs.legacy.workspaceTrashed":
        "Conversas removidas. O XML original está na Lixeira.",
      "dialogs.legacy.workspaceDeleted": "Conversas excluídas permanentemente.",
      "dialogs.legacy.workspaceKept": "Conversas mantidas. {reason}",
      "dialogs.legacy.reason.antigravity-ide":
        "O Antigravity 2 migrou essas conversas para ~/.gemini/antigravity e não lê mais esta pasta.",
      "dialogs.legacy.reason.gemini-cli":
        "O acesso de consumidor ao Gemini CLI terminou em junho de 2026. Remova apenas se não usar mais o Gemini CLI com Enterprise ou uma chave de API paga.",
      "dialogs.legacy.reason.jetbrains-ai-assistant":
        "O JetBrains AI Assistant está sendo substituído pelo JetBrains Air. Apenas a pasta de logs de eventos é removida; os arquivos XML do workspace da IDE permanecem intactos.",
    },
    fr: {
      "dialogs.cancel": "Annuler",
      "dialogs.close": "Fermer",
      "dialogs.workspace.offer":
        "Mettre cet espace de travail Codex à la corbeille",
      "dialogs.workspace.note":
        "Le dossier entier, y compris les fichiers générés et personnels, sera déplacé après la suppression de la session.",
      "dialogs.workspace.orphans": "Espaces de travail Codex orphelins",
      "dialogs.workspace.orphansCount":
        "Espaces de travail Codex orphelins ({count})",
      "dialogs.cleanup.button": "Nettoyage ▾",
      "dialogs.workspace.empty":
        "Aucun espace de travail Codex orphelin n’a pu être vérifié.",
      "dialogs.workspace.orphanNote":
        "Codex a enregistré ces dossiers, mais aucune session enregistrée ne les utilise. Sélectionnez les dossiers à mettre à la corbeille avec leur contenu.",
      "dialogs.workspace.trashed": "Espace de travail mis à la corbeille.",
      "dialogs.workspace.kept": "Espace de travail conservé. {reason}",
      "dialogs.workspace.trashedCount":
        "Espaces de travail Codex mis à la corbeille ({count}).",
      "dialogs.working": "En cours…",
      "dialogs.delete.progress": "Progression de la suppression",
      "dialogs.delete.titleTrash": {
        one: "Placer {count} session dans la Corbeille ?",
        other: "Placer {count} sessions dans la Corbeille ?",
      },
      "dialogs.delete.titleDelete": {
        one: "Supprimer {count} session ?",
        other: "Supprimer {count} sessions ?",
      },
      "dialogs.delete.trashNote": {
        one: "{count} session sera placée dans la Corbeille du système. Vous pourrez l'y restaurer.",
        other:
          "{count} sessions seront placées dans la Corbeille du système. Vous pourrez les y restaurer.",
      },
      "dialogs.delete.permanentNote": {
        one: "{count} session sera {permanently} par la commande de l'agent lui-même et ne pourra pas être restaurée.",
        other:
          "{count} sessions seront {permanently} par la commande de l'agent lui-même et ne pourront pas être restaurées.",
      },
      "dialogs.delete.permanently": "supprimée définitivement",
      "dialogs.delete.permanentBadge": "Définitive",
      "dialogs.delete.memoryHeading": "Mémoire du projet",
      "dialogs.delete.memoryOffer": {
        one: "Placer aussi la mémoire de {agent} pour {path} dans la Corbeille ({count} fichier)",
        other:
          "Placer aussi la mémoire de {agent} pour {path} dans la Corbeille ({count} fichiers)",
      },
      "dialogs.delete.memoryProjectGone":
        "Le dossier du projet n'existe plus, et ceci supprime la dernière session du projet.",
      "dialogs.delete.memoryProjectExists":
        "Ceci supprime la dernière session du projet, mais {agent} utiliserait encore cette mémoire la prochaine fois que vous y travaillerez.",
      "dialogs.delete.purgeHeading": "Données du projet",
      "dialogs.delete.purgeOffer":
        "Purger aussi les données de {agent} pour {path}",
      "dialogs.delete.purgeNote":
        "S'exécute après la suppression des sessions, et seulement s'il n'en reste aucune dans le projet. Supprime définitivement la mémoire du projet, ses prompts dans l'historique de {agent} et son entrée de configuration (confiance, outils autorisés, serveurs MCP).",
      "dialogs.delete.skipped": "Ignorées ({count})",
      "dialogs.delete.confirmDelete": "Supprimer",
      "dialogs.delete.confirmTrash": "Placer dans la Corbeille",
      "dialogs.delete.permanentFilesystemChoice":
        "Supprimer définitivement les fichiers de session",
      "dialogs.delete.permanentFilesystemWarning":
        "Les fichiers et dossiers de session listés seront supprimés définitivement. Cette action est irréversible.",
      "dialogs.delete.confirmPermanent": "Supprimer définitivement",
      "dialogs.files.databaseNote":
        "{agent} conserve toutes les sessions dans une seule base de données partagée : cette session n'a donc pas de fichiers propres. La supprimer efface ses lignes via la commande de {agent} lui-même ; le fichier de la base de données reste.",
      "dialogs.files.missing": "introuvable",
      "dialogs.files.showInFolder": "Afficher dans le dossier",
      "dialogs.legacy.button": "Données obsolètes ({count})",
      "dialogs.legacy.title": "Données d’agents obsolètes",
      "dialogs.legacy.note": "Sélectionnez les données obsolètes à supprimer.",
      "dialogs.legacy.empty": "Aucune donnée d’agent obsolète n’a été trouvée.",
      "dialogs.legacy.meta": {
        one: "{size} · {count} fichier",
        other: "{size} · {count} fichiers",
      },
      "dialogs.legacy.running":
        "Modifié récemment — attendez quelques minutes avant de supprimer.",
      "dialogs.legacy.permanentChoice":
        "Supprimer définitivement les données sélectionnées",
      "dialogs.legacy.permanentWarning":
        "Les données sélectionnées seront supprimées définitivement. Cette action est irréversible.",
      "dialogs.legacy.trashed": "Dossier déplacé vers la Corbeille.",
      "dialogs.legacy.deleted": "Dossier supprimé définitivement.",
      "dialogs.legacy.kept": "Dossier conservé. {reason}",
      "dialogs.legacy.workspaceNote":
        "Quittez l’IDE avant de supprimer ces conversations. Marduk retire l’historique d’AI Assistant de ce fichier. En mode corbeille, une copie du XML original est placée dans la corbeille.",
      "dialogs.legacy.workspaceTrashed":
        "Conversations supprimées. Le XML original est dans la corbeille.",
      "dialogs.legacy.workspaceDeleted":
        "Conversations supprimées définitivement.",
      "dialogs.legacy.workspaceKept": "Conversations conservées. {reason}",
      "dialogs.legacy.reason.antigravity-ide":
        "Antigravity 2 a migré ces conversations vers ~/.gemini/antigravity et ne lit plus ce dossier.",
      "dialogs.legacy.reason.gemini-cli":
        "L’accès grand public à Gemini CLI a pris fin en juin 2026. Ne supprimez ce dossier que si vous n’utilisez plus Gemini CLI avec Enterprise ou une clé API payante.",
      "dialogs.legacy.reason.jetbrains-ai-assistant":
        "JetBrains AI Assistant est remplacé par JetBrains Air. Seul le dossier des journaux d’événements est supprimé ; les fichiers XML d’espace de travail de l’IDE ne sont pas modifiés.",
    },
    de: {
      "dialogs.cancel": "Abbrechen",
      "dialogs.close": "Schließen",
      "dialogs.workspace.offer":
        "Diesen Codex-Arbeitsbereich in den Papierkorb verschieben",
      "dialogs.workspace.note":
        "Der gesamte Ordner einschließlich generierter und persönlicher Dateien wird nach dem Löschen der Sitzung verschoben.",
      "dialogs.workspace.orphans": "Verwaiste Codex-Arbeitsbereiche",
      "dialogs.workspace.orphansCount":
        "Verwaiste Codex-Arbeitsbereiche ({count})",
      "dialogs.cleanup.button": "Bereinigen ▾",
      "dialogs.workspace.empty":
        "Es konnten keine verwaisten Codex-Arbeitsbereiche bestätigt werden.",
      "dialogs.workspace.orphanNote":
        "Codex hat diese Ordner erfasst, aber keine gespeicherte Sitzung verwendet sie. Wähle die Ordner aus, die samt Inhalt in den Papierkorb verschoben werden sollen.",
      "dialogs.workspace.trashed":
        "Arbeitsbereich in den Papierkorb verschoben.",
      "dialogs.workspace.kept": "Arbeitsbereich beibehalten. {reason}",
      "dialogs.workspace.trashedCount":
        "Codex-Arbeitsbereiche in den Papierkorb verschoben ({count}).",
      "dialogs.working": "Wird ausgeführt …",
      "dialogs.delete.progress": "Löschfortschritt",
      "dialogs.delete.titleTrash": {
        one: "{count} Sitzung in den Papierkorb legen?",
        other: "{count} Sitzungen in den Papierkorb legen?",
      },
      "dialogs.delete.titleDelete": {
        one: "{count} Sitzung löschen?",
        other: "{count} Sitzungen löschen?",
      },
      "dialogs.delete.trashNote": {
        one: "{count} Sitzung wird in den Papierkorb des Systems gelegt. Dort können Sie sie wiederherstellen.",
        other:
          "{count} Sitzungen werden in den Papierkorb des Systems gelegt. Dort können Sie sie wiederherstellen.",
      },
      "dialogs.delete.permanentNote": {
        one: "{count} Sitzung wird mit dem eigenen Befehl des Agenten {permanently} und kann nicht wiederhergestellt werden.",
        other:
          "{count} Sitzungen werden mit dem eigenen Befehl des Agenten {permanently} und können nicht wiederhergestellt werden.",
      },
      "dialogs.delete.permanently": "endgültig gelöscht",
      "dialogs.delete.permanentBadge": "Endgültig",
      "dialogs.delete.memoryHeading": "Projektgedächtnis",
      "dialogs.delete.memoryOffer": {
        one: "Auch das Gedächtnis von {agent} für {path} in den Papierkorb legen ({count} Datei)",
        other:
          "Auch das Gedächtnis von {agent} für {path} in den Papierkorb legen ({count} Dateien)",
      },
      "dialogs.delete.memoryProjectGone":
        "Der Projektordner existiert nicht mehr, und damit wird die letzte Sitzung des Projekts gelöscht.",
      "dialogs.delete.memoryProjectExists":
        "Damit wird die letzte Sitzung des Projekts gelöscht, aber {agent} würde dieses Gedächtnis beim nächsten Mal, wenn Sie dort arbeiten, weiterhin verwenden.",
      "dialogs.delete.purgeHeading": "Projektdaten",
      "dialogs.delete.purgeOffer":
        "Auch die Daten von {agent} für {path} bereinigen",
      "dialogs.delete.purgeNote":
        "Läuft, nachdem die Sitzungen gelöscht wurden, und nur, wenn im Projekt keine mehr übrig ist. Löscht dauerhaft das Gedächtnis des Projekts, seine Prompts im Verlauf von {agent} und seinen Eintrag in den Einstellungen (Vertrauen, erlaubte Tools, MCP-Server).",
      "dialogs.delete.skipped": "Übersprungen ({count})",
      "dialogs.delete.confirmDelete": "Löschen",
      "dialogs.delete.confirmTrash": "In den Papierkorb legen",
      "dialogs.delete.permanentFilesystemChoice":
        "Sitzungsdateien endgültig löschen",
      "dialogs.delete.permanentFilesystemWarning":
        "Die aufgeführten Sitzungsdateien und -ordner werden endgültig gelöscht. Das lässt sich nicht rückgängig machen.",
      "dialogs.delete.confirmPermanent": "Endgültig löschen",
      "dialogs.files.databaseNote":
        "{agent} speichert alle Sitzungen in einer gemeinsamen Datenbank, daher hat diese Sitzung keine eigenen Dateien. Beim Löschen werden ihre Zeilen mit dem eigenen Befehl von {agent} entfernt; die Datenbankdatei bleibt erhalten.",
      "dialogs.files.missing": "fehlt",
      "dialogs.files.showInFolder": "Im Ordner anzeigen",
      "dialogs.legacy.button": "Altdaten ({count})",
      "dialogs.legacy.title": "Altdaten früherer Agenten",
      "dialogs.legacy.note":
        "Wähle die Altdaten aus, die du entfernen möchtest.",
      "dialogs.legacy.empty": "Es wurden keine Altdaten gefunden.",
      "dialogs.legacy.meta": {
        one: "{size} · {count} Datei",
        other: "{size} · {count} Dateien",
      },
      "dialogs.legacy.running":
        "Vor Kurzem geändert — warte einige Minuten vor dem Löschen.",
      "dialogs.legacy.permanentChoice": "Ausgewählte Daten endgültig löschen",
      "dialogs.legacy.permanentWarning":
        "Die ausgewählten Daten werden endgültig gelöscht. Dies kann nicht rückgängig gemacht werden.",
      "dialogs.legacy.trashed": "Ordner in den Papierkorb verschoben.",
      "dialogs.legacy.deleted": "Ordner endgültig gelöscht.",
      "dialogs.legacy.kept": "Ordner behalten. {reason}",
      "dialogs.legacy.workspaceNote":
        "Beende die IDE, bevor du diese Chats löschst. Marduk entfernt den Chatverlauf von AI Assistant aus dieser Datei. Im Papierkorbmodus wird eine Kopie der ursprünglichen XML-Datei in den Papierkorb verschoben.",
      "dialogs.legacy.workspaceTrashed":
        "Chats entfernt. Die ursprüngliche XML-Datei liegt im Papierkorb.",
      "dialogs.legacy.workspaceDeleted": "Chats endgültig gelöscht.",
      "dialogs.legacy.workspaceKept": "Chats behalten. {reason}",
      "dialogs.legacy.reason.antigravity-ide":
        "Antigravity 2 hat diese Unterhaltungen nach ~/.gemini/antigravity migriert und liest diesen Ordner nicht mehr.",
      "dialogs.legacy.reason.gemini-cli":
        "Der Endnutzerzugang für Gemini CLI endete im Juni 2026. Entferne diesen Ordner nur, wenn du Gemini CLI nicht mehr mit Enterprise oder einem kostenpflichtigen API-Schlüssel nutzt.",
      "dialogs.legacy.reason.jetbrains-ai-assistant":
        "JetBrains AI Assistant wird durch JetBrains Air ersetzt. Nur der Ereignisprotokoll-Ordner wird entfernt; IDE-Workspace-XML-Dateien bleiben unangetastet.",
    },
    ja: {
      "dialogs.cancel": "キャンセル",
      "dialogs.close": "閉じる",
      "dialogs.workspace.offer": "この Codex ワークスペースをゴミ箱に移動",
      "dialogs.workspace.note":
        "セッションを削除した後、生成ファイルや個人ファイルを含むフォルダー全体を移動します。",
      "dialogs.workspace.orphans": "孤立した Codex ワークスペース",
      "dialogs.workspace.orphansCount":
        "孤立した Codex ワークスペース ({count})",
      "dialogs.cleanup.button": "クリーンアップ ▾",
      "dialogs.workspace.empty":
        "孤立した Codex ワークスペースは確認できませんでした。",
      "dialogs.workspace.orphanNote":
        "これらのフォルダーは Codex に記録されていますが、保存済みのセッションでは使用されていません。内容ごとゴミ箱に移動するフォルダーを選択してください。",
      "dialogs.workspace.trashed": "ワークスペースをゴミ箱に移動しました。",
      "dialogs.workspace.kept": "ワークスペースを保持しました。{reason}",
      "dialogs.workspace.trashedCount":
        "Codex ワークスペースをゴミ箱に移動しました（{count} 件）。",
      "dialogs.working": "処理中…",
      "dialogs.delete.progress": "削除の進行状況",
      "dialogs.delete.titleTrash": {
        other: "{count} 件のセッションをゴミ箱に移動しますか？",
      },
      "dialogs.delete.titleDelete": {
        other: "{count} 件のセッションを削除しますか？",
      },
      "dialogs.delete.trashNote": {
        other:
          "{count} 件のセッションをシステムのゴミ箱に移動します。ゴミ箱から元に戻せます。",
      },
      "dialogs.delete.permanentNote": {
        other:
          "{count} 件のセッションはエージェント自身のコマンドで{permanently}され、元に戻せません。",
      },
      "dialogs.delete.permanently": "完全に削除",
      "dialogs.delete.permanentBadge": "完全削除",
      "dialogs.delete.memoryHeading": "プロジェクトのメモリ",
      "dialogs.delete.memoryOffer": {
        other:
          "{path} の {agent} のメモリもゴミ箱に移動する（{count} ファイル）",
      },
      "dialogs.delete.memoryProjectGone":
        "プロジェクトフォルダはもう存在せず、この操作でプロジェクトの最後のセッションが削除されます。",
      "dialogs.delete.memoryProjectExists":
        "この操作でプロジェクトの最後のセッションが削除されますが、次にそこで作業するときも {agent} はこのメモリを使います。",
      "dialogs.delete.purgeHeading": "プロジェクトのデータ",
      "dialogs.delete.purgeOffer": "{path} の {agent} のデータも消去する",
      "dialogs.delete.purgeNote":
        "セッションの削除後に、プロジェクトにセッションが残っていない場合だけ実行されます。プロジェクトのメモリ、{agent} のプロンプト履歴にあるそのプロジェクトのプロンプト、設定のエントリ（信頼、許可したツール、MCP サーバー）を完全に削除します。",
      "dialogs.delete.skipped": "スキップ（{count}）",
      "dialogs.delete.confirmDelete": "削除",
      "dialogs.delete.confirmTrash": "ゴミ箱に移動",
      "dialogs.delete.permanentFilesystemChoice":
        "セッションファイルを完全に削除する",
      "dialogs.delete.permanentFilesystemWarning":
        "一覧にあるセッションファイルとフォルダーは完全に削除されます。この操作は元に戻せません。",
      "dialogs.delete.confirmPermanent": "完全に削除する",
      "dialogs.files.databaseNote":
        "{agent} はすべてのセッションを 1 つの共有データベースに保存するため、このセッション自体のファイルはありません。削除すると {agent} 自身のコマンドでその行が削除されます。データベースファイルは残ります。",
      "dialogs.files.missing": "見つかりません",
      "dialogs.files.showInFolder": "フォルダで表示",
      "dialogs.legacy.button": "旧データ ({count})",
      "dialogs.legacy.title": "旧エージェントのデータ",
      "dialogs.legacy.note": "削除する旧データを選択してください。",
      "dialogs.legacy.empty": "旧エージェントのデータは見つかりませんでした。",
      "dialogs.legacy.meta": {
        other: "{size} · {count} 件のファイル",
      },
      "dialogs.legacy.running":
        "最近変更されました — 削除する前に数分お待ちください。",
      "dialogs.legacy.permanentChoice": "選択したデータを完全に削除する",
      "dialogs.legacy.permanentWarning":
        "選択したデータは完全に削除されます。この操作は元に戻せません。",
      "dialogs.legacy.trashed": "フォルダをゴミ箱に移動しました。",
      "dialogs.legacy.deleted": "フォルダを完全に削除しました。",
      "dialogs.legacy.kept": "フォルダを残しました。{reason}",
      "dialogs.legacy.workspaceNote":
        "チャットを削除する前に IDE を終了してください。Marduk はこのファイルから AI Assistant のチャット履歴を削除します。ゴミ箱モードでは元の XML のコピーがゴミ箱に入ります。",
      "dialogs.legacy.workspaceTrashed":
        "チャットを削除しました。元の XML はゴミ箱にあります。",
      "dialogs.legacy.workspaceDeleted": "チャットを完全に削除しました。",
      "dialogs.legacy.workspaceKept": "チャットを残しました。{reason}",
      "dialogs.legacy.reason.antigravity-ide":
        "Antigravity 2 はこれらの会話を ~/.gemini/antigravity に移行済みで、このフォルダは読み込まれません。",
      "dialogs.legacy.reason.gemini-cli":
        "Gemini CLI の一般向け提供は 2026 年 6 月に終了しました。Enterprise や有料 API キーで Gemini CLI を使っていない場合のみ削除してください。",
      "dialogs.legacy.reason.jetbrains-ai-assistant":
        "JetBrains AI Assistant は JetBrains Air に置き換えられます。イベントログのフォルダのみが削除され、IDE のワークスペース XML ファイルは変更されません。",
    },
    ko: {
      "dialogs.cancel": "취소",
      "dialogs.close": "닫기",
      "dialogs.workspace.offer": "이 Codex 작업 공간을 휴지통으로 이동",
      "dialogs.workspace.note":
        "세션을 삭제한 뒤 생성된 파일과 개인 파일을 포함한 폴더 전체를 이동합니다.",
      "dialogs.workspace.orphans": "연결이 끊긴 Codex 작업 공간",
      "dialogs.workspace.orphansCount": "연결이 끊긴 Codex 작업 공간 ({count})",
      "dialogs.cleanup.button": "정리 ▾",
      "dialogs.workspace.empty":
        "연결이 끊긴 Codex 작업 공간을 확인할 수 없습니다.",
      "dialogs.workspace.orphanNote":
        "Codex에 기록된 폴더지만 저장된 세션에서 사용하지 않습니다. 내용과 함께 휴지통으로 옮길 폴더를 선택하세요.",
      "dialogs.workspace.trashed": "작업 공간을 휴지통으로 옮겼습니다.",
      "dialogs.workspace.kept": "작업 공간을 유지했습니다. {reason}",
      "dialogs.workspace.trashedCount":
        "Codex 작업 공간을 휴지통으로 옮겼습니다({count}개).",
      "dialogs.working": "처리 중…",
      "dialogs.delete.progress": "삭제 진행률",
      "dialogs.delete.titleTrash": {
        other: "세션 {count}개를 휴지통으로 이동할까요?",
      },
      "dialogs.delete.titleDelete": {
        other: "세션 {count}개를 삭제할까요?",
      },
      "dialogs.delete.trashNote": {
        other:
          "세션 {count}개가 시스템 휴지통으로 이동됩니다. 휴지통에서 복원할 수 있습니다.",
      },
      "dialogs.delete.permanentNote": {
        other:
          "세션 {count}개가 에이전트 자체 명령으로 {permanently}되며 복원할 수 없습니다.",
      },
      "dialogs.delete.permanently": "영구 삭제",
      "dialogs.delete.permanentBadge": "영구",
      "dialogs.delete.memoryHeading": "프로젝트 메모리",
      "dialogs.delete.memoryOffer": {
        other:
          "{path}에 대한 {agent} 메모리도 휴지통으로 이동 (파일 {count}개)",
      },
      "dialogs.delete.memoryProjectGone":
        "프로젝트 폴더가 더 이상 없으며, 이 작업으로 프로젝트의 마지막 세션이 삭제됩니다.",
      "dialogs.delete.memoryProjectExists":
        "이 작업으로 프로젝트의 마지막 세션이 삭제되지만, 다음에 그 프로젝트에서 작업할 때 {agent}는 이 메모리를 계속 사용합니다.",
      "dialogs.delete.purgeHeading": "프로젝트 데이터",
      "dialogs.delete.purgeOffer": "{path}에 대한 {agent} 데이터도 정리",
      "dialogs.delete.purgeNote":
        "세션을 삭제한 뒤, 프로젝트에 남은 세션이 없을 때만 실행됩니다. 프로젝트의 메모리, {agent} 프롬프트 기록에 있는 프로젝트의 프롬프트, 설정 항목(신뢰, 허용된 도구, MCP 서버)을 영구적으로 삭제합니다.",
      "dialogs.delete.skipped": "건너뜀 ({count})",
      "dialogs.delete.confirmDelete": "삭제",
      "dialogs.delete.confirmTrash": "휴지통으로 이동",
      "dialogs.delete.permanentFilesystemChoice": "세션 파일 영구 삭제",
      "dialogs.delete.permanentFilesystemWarning":
        "목록에 있는 세션 파일과 폴더가 영구적으로 삭제됩니다. 이 작업은 되돌릴 수 없습니다.",
      "dialogs.delete.confirmPermanent": "영구 삭제",
      "dialogs.files.databaseNote":
        "{agent}는 모든 세션을 하나의 공유 데이터베이스에 보관하므로 이 세션에는 자체 파일이 없습니다. 삭제하면 {agent} 자체 명령으로 해당 행이 제거되며, 데이터베이스 파일은 남습니다.",
      "dialogs.files.missing": "없음",
      "dialogs.files.showInFolder": "폴더에서 보기",
      "dialogs.legacy.button": "이전 데이터 ({count})",
      "dialogs.legacy.title": "이전 에이전트 데이터",
      "dialogs.legacy.note": "삭제할 이전 데이터를 선택하세요.",
      "dialogs.legacy.empty": "이전 에이전트 데이터를 찾지 못했습니다.",
      "dialogs.legacy.meta": {
        other: "{size} · 파일 {count}개",
      },
      "dialogs.legacy.running":
        "최근에 수정되었습니다 — 삭제하기 전에 몇 분 기다리세요.",
      "dialogs.legacy.permanentChoice": "선택한 데이터를 영구 삭제",
      "dialogs.legacy.permanentWarning":
        "선택한 데이터가 영구적으로 삭제됩니다. 되돌릴 수 없습니다.",
      "dialogs.legacy.trashed": "폴더를 휴지통으로 옮겼습니다.",
      "dialogs.legacy.deleted": "폴더를 영구 삭제했습니다.",
      "dialogs.legacy.kept": "폴더를 유지했습니다. {reason}",
      "dialogs.legacy.workspaceNote":
        "채팅을 삭제하기 전에 IDE를 종료하세요. Marduk은 이 파일에서 AI Assistant 채팅 기록을 삭제합니다. 휴지통 모드에서는 원본 XML의 사본을 휴지통에 저장합니다.",
      "dialogs.legacy.workspaceTrashed":
        "채팅을 삭제했습니다. 원본 XML은 휴지통에 있습니다.",
      "dialogs.legacy.workspaceDeleted": "채팅을 영구 삭제했습니다.",
      "dialogs.legacy.workspaceKept": "채팅을 유지했습니다. {reason}",
      "dialogs.legacy.reason.antigravity-ide":
        "Antigravity 2가 이 대화를 ~/.gemini/antigravity로 이전했으며 더 이상 이 폴더를 읽지 않습니다.",
      "dialogs.legacy.reason.gemini-cli":
        "Gemini CLI 일반 사용자 지원은 2026년 6월에 종료되었습니다. Enterprise 또는 유료 API 키로 더 이상 사용하지 않는 경우에만 제거하세요.",
      "dialogs.legacy.reason.jetbrains-ai-assistant":
        "JetBrains AI Assistant는 JetBrains Air로 대체되고 있습니다. 이벤트 로그 폴더만 제거되며 IDE 작업 공간 XML 파일은 그대로 유지됩니다.",
    },
    "zh-Hans": {
      "dialogs.cancel": "取消",
      "dialogs.close": "关闭",
      "dialogs.workspace.offer": "将此 Codex 工作区移到废纸篓",
      "dialogs.workspace.note":
        "删除会话后，将移动整个文件夹，包括生成的文件和个人文件。",
      "dialogs.workspace.orphans": "没有关联会话的 Codex 工作区",
      "dialogs.workspace.orphansCount": "没有关联会话的 Codex 工作区 ({count})",
      "dialogs.cleanup.button": "清理 ▾",
      "dialogs.workspace.empty": "未能确认有任何未关联的 Codex 工作区。",
      "dialogs.workspace.orphanNote":
        "Codex 记录了这些文件夹，但没有已保存的会话在使用它们。请选择要连同内容一起移到废纸篓的文件夹。",
      "dialogs.workspace.trashed": "工作区已移到废纸篓。",
      "dialogs.workspace.kept": "已保留工作区。{reason}",
      "dialogs.workspace.trashedCount":
        "已将 Codex 工作区移到废纸篓（{count} 个）。",
      "dialogs.working": "正在处理…",
      "dialogs.delete.progress": "删除进度",
      "dialogs.delete.titleTrash": {
        other: "将 {count} 个会话移到废纸篓？",
      },
      "dialogs.delete.titleDelete": {
        other: "删除 {count} 个会话？",
      },
      "dialogs.delete.trashNote": {
        other: "{count} 个会话将被移到系统废纸篓，你可以从那里恢复。",
      },
      "dialogs.delete.permanentNote": {
        other: "{count} 个会话将由智能体自己的命令{permanently}，无法恢复。",
      },
      "dialogs.delete.permanently": "永久删除",
      "dialogs.delete.permanentBadge": "永久",
      "dialogs.delete.memoryHeading": "项目记忆",
      "dialogs.delete.memoryOffer": {
        other: "同时将 {agent} 在 {path} 的记忆移到废纸篓（{count} 个文件）",
      },
      "dialogs.delete.memoryProjectGone":
        "项目文件夹已不存在，此操作将删除该项目的最后一个会话。",
      "dialogs.delete.memoryProjectExists":
        "此操作将删除该项目的最后一个会话，但下次你在那里工作时，{agent} 仍会使用这些记忆。",
      "dialogs.delete.purgeHeading": "项目数据",
      "dialogs.delete.purgeOffer": "同时清除 {agent} 中 {path} 的数据",
      "dialogs.delete.purgeNote":
        "在会话删除后运行，且仅在项目中没有剩余会话时运行。它会永久删除项目的记忆、{agent} 提示历史中该项目的提示，以及它的设置条目（信任、允许的工具、MCP 服务器）。",
      "dialogs.delete.skipped": "已跳过（{count}）",
      "dialogs.delete.confirmDelete": "删除",
      "dialogs.delete.confirmTrash": "移到废纸篓",
      "dialogs.delete.permanentFilesystemChoice": "永久删除会话文件",
      "dialogs.delete.permanentFilesystemWarning":
        "列出的会话文件和文件夹将被永久删除。此操作无法撤销。",
      "dialogs.delete.confirmPermanent": "永久删除",
      "dialogs.files.databaseNote":
        "{agent} 将所有会话保存在一个共享数据库中，因此此会话没有自己的文件。删除它会通过 {agent} 自己的命令移除其数据行；数据库文件会保留。",
      "dialogs.files.missing": "缺失",
      "dialogs.files.showInFolder": "在文件夹中显示",
      "dialogs.legacy.button": "旧版数据 ({count})",
      "dialogs.legacy.title": "旧版代理数据",
      "dialogs.legacy.note": "选择要移除的旧版数据。",
      "dialogs.legacy.empty": "未找到旧版代理数据。",
      "dialogs.legacy.meta": {
        other: "{size} · {count} 个文件",
      },
      "dialogs.legacy.running": "最近刚修改过 — 请等待几分钟后再删除。",
      "dialogs.legacy.permanentChoice": "永久删除所选数据",
      "dialogs.legacy.permanentWarning": "所选数据将被永久删除，无法撤销。",
      "dialogs.legacy.trashed": "文件夹已移至废纸篓。",
      "dialogs.legacy.deleted": "文件夹已永久删除。",
      "dialogs.legacy.kept": "已保留文件夹。{reason}",
      "dialogs.legacy.workspaceNote":
        "移除这些聊天前请退出 IDE。Marduk 会从此文件中移除 AI Assistant 聊天记录。使用回收站模式时，原始 XML 的副本会放入回收站。",
      "dialogs.legacy.workspaceTrashed": "已移除聊天。原始 XML 位于回收站中。",
      "dialogs.legacy.workspaceDeleted": "已永久移除聊天。",
      "dialogs.legacy.workspaceKept": "已保留聊天。{reason}",
      "dialogs.legacy.reason.antigravity-ide":
        "Antigravity 2 已将这些对话迁移到 ~/.gemini/antigravity，不再读取此文件夹。",
      "dialogs.legacy.reason.gemini-cli":
        "Gemini CLI 的个人访问已于 2026 年 6 月结束。仅当您不再通过 Enterprise 或付费 API 密钥使用 Gemini CLI 时才应删除。",
      "dialogs.legacy.reason.jetbrains-ai-assistant":
        "JetBrains AI Assistant 正被 JetBrains Air 取代。此处仅删除事件日志文件夹，不会改动 IDE 工作区 XML 文件。",
    },
    ru: {
      "dialogs.cancel": "Отмена",
      "dialogs.close": "Закрыть",
      "dialogs.workspace.offer":
        "Переместить эту рабочую папку Codex в корзину",
      "dialogs.workspace.note":
        "После удаления сеанса вся папка, включая созданные и личные файлы, будет перемещена в корзину.",
      "dialogs.workspace.orphans": "Рабочие папки Codex без сеансов",
      "dialogs.workspace.orphansCount":
        "Рабочие папки Codex без сеансов ({count})",
      "dialogs.cleanup.button": "Очистка ▾",
      "dialogs.workspace.empty":
        "Не удалось подтвердить наличие рабочих папок Codex без сеансов.",
      "dialogs.workspace.orphanNote":
        "Codex записал эти папки, но ни один сохранённый сеанс их не использует. Выберите папки, которые хотите переместить в корзину вместе с содержимым.",
      "dialogs.workspace.trashed": "Рабочая папка перемещена в корзину.",
      "dialogs.workspace.kept": "Рабочая папка сохранена. {reason}",
      "dialogs.workspace.trashedCount":
        "Рабочие папки Codex перемещены в корзину ({count}).",
      "dialogs.working": "Выполняется…",
      "dialogs.delete.progress": "Ход удаления",
      "dialogs.delete.titleTrash": {
        one: "Переместить {count} сессию в Корзину?",
        few: "Переместить {count} сессии в Корзину?",
        many: "Переместить {count} сессий в Корзину?",
        other: "Переместить {count} сессии в Корзину?",
      },
      "dialogs.delete.titleDelete": {
        one: "Удалить {count} сессию?",
        few: "Удалить {count} сессии?",
        many: "Удалить {count} сессий?",
        other: "Удалить {count} сессии?",
      },
      "dialogs.delete.trashNote": {
        one: "{count} сессия будет перемещена в системную Корзину. Оттуда её можно восстановить.",
        few: "{count} сессии будут перемещены в системную Корзину. Оттуда их можно восстановить.",
        many: "{count} сессий будут перемещены в системную Корзину. Оттуда их можно восстановить.",
        other:
          "{count} сессии будут перемещены в системную Корзину. Оттуда их можно восстановить.",
      },
      "dialogs.delete.permanentNote": {
        one: "{count} сессия будет {permanently} собственной командой агента, и восстановить её будет нельзя.",
        few: "{count} сессии будут {permanently} собственной командой агента, и восстановить их будет нельзя.",
        many: "{count} сессий будут {permanently} собственной командой агента, и восстановить их будет нельзя.",
        other:
          "{count} сессии будут {permanently} собственной командой агента, и восстановить их будет нельзя.",
      },
      "dialogs.delete.permanently": "удалены безвозвратно",
      "dialogs.delete.permanentBadge": "Безвозвратно",
      "dialogs.delete.memoryHeading": "Память проекта",
      "dialogs.delete.memoryOffer": {
        one: "Также переместить память {agent} для {path} в Корзину ({count} файл)",
        few: "Также переместить память {agent} для {path} в Корзину ({count} файла)",
        many: "Также переместить память {agent} для {path} в Корзину ({count} файлов)",
        other:
          "Также переместить память {agent} для {path} в Корзину ({count} файла)",
      },
      "dialogs.delete.memoryProjectGone":
        "Папки проекта больше нет, и это удаляет последнюю сессию проекта.",
      "dialogs.delete.memoryProjectExists":
        "Это удаляет последнюю сессию проекта, но {agent} продолжит использовать эту память, когда вы снова будете там работать.",
      "dialogs.delete.purgeHeading": "Данные проекта",
      "dialogs.delete.purgeOffer": "Также очистить данные {agent} для {path}",
      "dialogs.delete.purgeNote":
        "Выполняется после удаления сессий и только если в проекте не осталось ни одной. Безвозвратно удаляет память проекта, его запросы в истории {agent} и его запись в настройках (доверие, разрешённые инструменты, MCP-серверы).",
      "dialogs.delete.skipped": "Пропущено ({count})",
      "dialogs.delete.confirmDelete": "Удалить",
      "dialogs.delete.confirmTrash": "Переместить в Корзину",
      "dialogs.delete.permanentFilesystemChoice":
        "Удалить файлы сеансов безвозвратно",
      "dialogs.delete.permanentFilesystemWarning":
        "Указанные файлы и папки сеансов будут удалены безвозвратно. Это действие нельзя отменить.",
      "dialogs.delete.confirmPermanent": "Удалить безвозвратно",
      "dialogs.files.databaseNote":
        "{agent} хранит все сессии в одной общей базе данных, поэтому у этой сессии нет собственных файлов. При удалении её строки удаляются собственной командой {agent}; файл базы данных остаётся.",
      "dialogs.files.missing": "отсутствует",
      "dialogs.files.showInFolder": "Показать в папке",
      "dialogs.legacy.button": "Устаревшие данные ({count})",
      "dialogs.legacy.title": "Данные устаревших агентов",
      "dialogs.legacy.note":
        "Выберите устаревшие данные, которые хотите удалить.",
      "dialogs.legacy.empty": "Данные устаревших агентов не найдены.",
      "dialogs.legacy.meta": {
        one: "{size} · {count} файл",
        few: "{size} · {count} файла",
        many: "{size} · {count} файлов",
        other: "{size} · {count} файла",
      },
      "dialogs.legacy.running":
        "Недавно изменялась — подождите несколько минут перед удалением.",
      "dialogs.legacy.permanentChoice": "Удалить выбранные данные навсегда",
      "dialogs.legacy.permanentWarning":
        "Выбранные данные будут удалены навсегда. Это действие нельзя отменить.",
      "dialogs.legacy.trashed": "Папка перемещена в корзину.",
      "dialogs.legacy.deleted": "Папка удалена навсегда.",
      "dialogs.legacy.kept": "Папка сохранена. {reason}",
      "dialogs.legacy.workspaceNote":
        "Закройте IDE перед удалением чатов. Marduk удалит историю AI Assistant из этого файла. При удалении в корзину туда помещается копия исходного XML.",
      "dialogs.legacy.workspaceTrashed":
        "Чаты удалены. Исходный XML в корзине.",
      "dialogs.legacy.workspaceDeleted": "Чаты удалены навсегда.",
      "dialogs.legacy.workspaceKept": "Чаты сохранены. {reason}",
      "dialogs.legacy.reason.antigravity-ide":
        "Antigravity 2 перенёс эти диалоги в ~/.gemini/antigravity и больше не читает эту папку.",
      "dialogs.legacy.reason.gemini-cli":
        "Потребительский доступ к Gemini CLI закрылся в июне 2026 года. Удаляйте только если больше не пользуетесь Gemini CLI через Enterprise или платный API-ключ.",
      "dialogs.legacy.reason.jetbrains-ai-assistant":
        "JetBrains AI Assistant заменяется на JetBrains Air. Удаляется только папка журнала событий; XML-файлы рабочего пространства IDE не затрагиваются.",
    },
  },
);
