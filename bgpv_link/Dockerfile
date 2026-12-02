FROM tailscale/tailscale:stable
RUN apk add --no-cache jq curl
COPY run.sh /run.sh
COPY bgpv_prava /bgpv/bgpv_prava
COPY bgpv_katalog /bgpv/bgpv_katalog
COPY bgpv_programi /bgpv/bgpv_programi
COPY bgpv_uvedomi /bgpv/bgpv_uvedomi
RUN chmod a+x /run.sh
CMD ["/run.sh"]
