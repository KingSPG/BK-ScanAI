"""Workshop Mailer Class (`ws_includes/mailer/class_ws_mailer.py`)."""


class WS_Mailer:
    def __init__(self, exceptions: bool = False) -> None:
        self.exceptions = exceptions
        self.From = "noreply@bkscanai.com"
        self.FromName = "BK ScanAI Workshop"
        self.Subject = ""
        self.Body = ""
        self.recipients: list[str] = []

    def addAddress(self, address: str) -> None:
        if address:
            self.recipients.append(address)

    def send(self) -> bool:
        return bool(self.recipients and self.Subject)
