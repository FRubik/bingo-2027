class Recusado(Exception):
    """O pedido não pode ser atendido. Leva todos os motivos de uma vez."""

    def __init__(self, *motivos):
        super().__init__("\n".join(motivos))
        self.motivos = motivos
