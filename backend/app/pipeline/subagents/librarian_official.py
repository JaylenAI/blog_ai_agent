from app.claude.prompts.researcher import LibrarianPrompt, OfficialLibrarianPrompt
from app.pipeline.subagents.base import LibrarianSubagent


class OfficialLibrarian(LibrarianSubagent):
    @property
    def name(self) -> str:
        return "librarian-official"

    @property
    def source_type(self) -> str:
        return "official"

    def _get_prompt(self) -> LibrarianPrompt:
        return OfficialLibrarianPrompt()
