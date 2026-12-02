FROM tailscale/tailscale:stable
RUN apk add --no-cache jq
COPY run.sh /run.sh
COPY bgpv_prava /bgpv/bgpv_prava
COPY bgpv_katalog /bgpv/bgpv_katalog
RUN chmod a+x /run.sh
CMD ["/run.sh"]
