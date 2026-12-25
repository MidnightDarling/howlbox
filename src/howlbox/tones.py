"""How each notification sound is made: sines, worked out for one moment at a time. alerts.py rings them."""
from math import exp, sin, tau

# The second note of the hammer, in Hz, and how long after the first it falls. Each time it is rung the next of them is played.
HAMMER_ENDS = ((440.00, .200), (493.88, .235), (392.00, .180), (659.25, .265))
# When each stroke of the moth's wings falls, how strong it is, and whether it goes up. The last three come after the lamp.
MOTH_STROKES = ((0, .34, 0), (.08, .48, 1), (.1552, .62, 0), (.2259, .74, 1), (.2923, .70, 0), (.3548, .52, 1),
                (.6685, .30, 1), (.7485, .20, 0), (.8385, .12, 1))
# Each step on tiptoe: when, its note, its weight, and how soon it is gone.
TOE_STEPS = ((0, 293.66, .50, 15), (.125, 329.63, .40, 17), (.300, 392, .20, 26), (.340, 440, .62, 5.6),
             (.560, 587.33, .17, 12), (.660, 440, .15, 11))
# The three pipes: how strong each is, and when it blows which note.
PIPE_WAYS = ((.50, ((0, 293.66), (.17, 329.63), (.34, 392), (.50, 493.88))),
             (.44, ((.07, 220.245), (.20, 246.94), (.29, 220.245), (.42, 293.66), (.55, 392))),
             (.24, ((.12, 587.33), (.25, 493.88), (.46, 587.33), (.57, 493.88))))


def _pulse(t):
    """Three soft electronic blips on one note, each quieter than the last."""
    value = 0
    for start, level in ((0, 1), (.095, .62), (.19, .38)):
        u = t - start
        if u < 0:
            break
        phase = tau*830.61*u
        value += level*(1-exp(-420*u))*exp(-21*u)*sin(phase + 1.7*exp(-34*u)*sin(2*phase))
    return value


def _swell(x):
    """From 0 to 1 without a corner at either end."""
    x = max(0, min(1, x))
    return x*x*(3-2*x)


# The porch light, the hammer, the warm water, the moth, the steps on tiptoe and the three pipes say one sentence, each in its
# own way: they set out from a D and go to an A, in the glow of the same lamp. So they go together when several apps answer at once.
D, A = 293.66, 440


def _light(u):
    """The lamp: it comes on slowly, wavers a little and fades."""
    if u <= 0:
        return 0
    return _swell(u/.20)*exp(-3.6*u) * sum(gain*sin(tau*hz*u) for hz, gain in ((A, 1), (441.4, .7), (659.25, .55), (880, .16)))


def _porch(t):
    """Two knocks on a door. Where a third would fall nobody knocks: a light comes on."""
    value = 0
    for start, level in ((0, 1), (.25, .92)):
        u = t - start
        if u > 0:
            # The second of these is what a small speaker can carry of the first.
            value += level*(1-exp(-900*u)) * sum(gain*exp(-decay*u)*sin(tau*hz*u) for hz, gain, decay in (
                (146.83, 1, 15), (293.66, .62, 19), (431, .34, 27), (702, .16, 44), (1290, .07, 90)))
    return value + .42*_light(t-.44)


def _felt(hz, u):
    """One note of a hammer in felt, and the hum that opens after it."""
    if u <= 0:
        return 0
    phase = tau*hz*u
    strike = (1-exp(-260*u)) * (
        exp(-8*u)*sin(phase) + .30*exp(-13*u)*sin(2*phase)
        + .13*exp(-22*u)*sin(3.01*phase) + .05*exp(-45*u)*sin(5.05*phase))
    hum = _swell(u/.22)*exp(-3.4*u)*(sin(phase) + .8*sin(1.0035*phase) + .14*sin(2*phase))
    return strike + .30*hum


def _hammer(t, take):
    """Two notes. The first is always the same; the second is lighter, and never the one that would close the phrase."""
    hz, pause = HAMMER_ENDS[take]
    return _felt(D, t) + .62*_felt(hz, t-pause)


def _bubble(u, low, high, slow, decay):
    """A bubble on its way up, trembling less the higher it is."""
    if u <= 0:
        return 0
    phase = tau*(low*u + (high-low)*(u-slow*(1-exp(-u/slow)))) + .35*exp(-7*u)*sin(tau*13*u)
    return _swell(u/.045)*exp(-decay*u)*(sin(phase) + .06*sin(2*phase))


def _soft(u, hz, rise, decay=6.5):
    """The hammer's note without its edge: it swells in instead of striking."""
    if u <= 0:
        return 0
    phase = tau*hz*u
    note = exp(-decay*u)*(sin(phase) + .20*exp(-5*u)*sin(2*phase))
    return _swell(u/rise)*(note + .22*_swell(u/.22)*exp(-3.4*u)*(sin(phase) + .8*sin(1.0035*phase)))


def _cup(t):
    """Two bubbles float up, the second from the D to the A, and touch a cup of warm water. Three rings go outward."""
    return (.34*_bubble(t, 205, D, .06, 11) + .72*_bubble(t-.12, D, A, .085, 6.5) + .52*_soft(t-.38, A, .05)
            + .15*_soft(t-.55, 659.25, .06, 7.5) + .11*_soft(t-.74, 2*D, .06, 7.5) + .07*_soft(t-.98, A, .06, 7.5)
            + .30*_light(t-.43))


def _wing(u, up):
    """One stroke of a wing, up on the D or down on the A below it, and the dull puff of air it moves."""
    if not 0 < u < .30:
        return 0
    phase = tau*(D if up else .75*D)*u
    lift = 1.12 if up else 1
    puff = exp(-52*u)*sum(gain*sin(tau*hz*lift*u + turn) for hz, gain, turn in (
        (174, 1, 0), (247, .7, 1.1), (356, .45, 2.3), (518, .2, .7))) if u < .12 else 0
    return _swell(u/.012)*(exp(-21*u)*(sin(phase) + .30*exp(-12*u)*sin(2*phase)) + .22*puff)


def _moth(t):
    """A moth comes nearer, faster and faster, bumps against the lamp on the A and settles."""
    wings = sum(level*_wing(t-start, up) for start, level, up in MOTH_STROKES)
    return .62*wings + .62*_soft(t-.4085, A, .070) + .36*_light(t-.4585)


def _toe(u, hz, weight, decay):
    """One small step: a round wooden note, a glint that is gone at once, and the soft pad of a foot."""
    if u <= 0:
        return 0
    phase = tau*hz*u
    note = (exp(-decay*u)*(sin(phase) + .35*sin(1.003*phase)) + .13*exp(-26*u)*sin(2*phase)
            + .05*exp(-40*u)*sin(3.98*phase) + .12*exp(-60*u)*sin(tau*165*u))
    # The step it comes to stand on, the one that rings longest, is set down more slowly.
    return weight*_swell(u/(.040 if decay < 7 else .020))*note


def _toes(t):
    """Somebody small comes on tiptoe, brushes the G, stands on the A and sways a little."""
    return sum(_toe(t-start, hz, weight, decay) for start, hz, weight, decay in TOE_STEPS) + .30*_light(t-.40)


def _pipe(u, hz):
    """A short breath in a wooden pipe."""
    if not 0 < u < .20:
        return 0
    phase = tau*hz*u
    return _swell(u/.022)*_swell((.20-u)/.14)*(sin(phase) + .20*sin(2*phase) + .07*sin(3*phase))


def _pipes(t):
    """Three voices, each on a way and at a pace of its own, arrive on one chord."""
    ways = sum(level*_pipe(t-start, hz) for level, way in PIPE_WAYS for start, hz in way)
    return ways + .56*_soft(t-.66, A, .045) + .26*_soft(t-.66, D, .06) + .10*_soft(t-.66, 659.25, .08) + .36*_light(t-.70)


# Those of the family that are the same each time they are rung.
FAMILY = {"porch": _porch, "cup": _cup, "moth": _moth, "toes": _toes, "pipes": _pipes}


def voice(tone, t, take=0):
    """The sound `tone` at `t` seconds, before it is brought to its level."""
    if tone == "hammer":
        return _hammer(t, take)
    if tone in FAMILY:
        return FAMILY[tone](t)
    if tone == "pulse":
        return _pulse(t)
    if tone == "flute":
        u, hz = (t, 587.33) if t < .19 else (t-.19, 880)
        phase = tau*hz*u
        return (1-exp(-90*u))*exp(-10*u)*(sin(phase)+.16*sin(2*phase))
    if tone == "drum":
        # A single low strike. The higher modes carry on small speakers.
        phase = tau * (176*t + 5.4*(1-exp(-t/.023)))
        return (1-exp(-820*t)) * (
            exp(-10*t)*sin(phase) + .55*exp(-14*t)*sin(1.61*phase)
            + .30*exp(-24*t)*sin(2.15*phase) + .19*exp(-100*t)*sin(5.4*phase))
    if tone == "glass":
        # A light glass chime with a beating fundamental and a bright attack.
        phase = tau*1174.66*t
        return (1-exp(-480*t)) * (
            exp(-5.7*t)*(sin(phase) + .36*sin(phase + tau*3.2*t))
            + .29*exp(-10*t)*sin(2.71*phase) + .09*exp(-26*t)*sin(4.16*phase))
    if tone == "water":
        # A rising bubble with a short, quieter harmonic.
        phase = tau * (520*t + 690*(t - .075*(1-exp(-t/.075))))
        return (1-exp(-t*190))*exp(-10*t)*(sin(phase) + .12*sin(2*phase))
    if tone == "wood":
        strikes = ((0, 710), (.157, 452))
        decay, overtone, gain = 31, 2.68, .40
    else:
        strikes = ((0, 392), (.108, 493.88), (.225, 659.25))
        decay, overtone, gain = 9, 2.005, .32
    value = 0
    for start, hz in strikes:
        u = t - start
        if u < 0:
            break
        phase = tau*hz*u
        value += (1-exp(-u*880))*exp(-decay*u) * (
            sin(phase) + gain*exp(-18*u)*sin(overtone*phase) + .12*sin(3.97*phase))
    return value


def takes(tone):
    """In how many ways a sound can be rung."""
    return len(HAMMER_ENDS) if tone == "hammer" else 1
